import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { hashAccountKey } from "@getpaseo/plugin/server/usage";
import { saveCredential } from "../server/cred.ts";
import { readSnapshot, snapshotPath } from "../server/snapshot.ts";
import { clearCachedUsage, fetchReport, listAccounts } from "../server/usage.ts";
import { createStorageFixture, freezeClock, installFetchSpy, type CannedReply, type FetchSpy } from "./helpers.ts";

const storage = createStorageFixture();
const CLOCK_START_MS = Date.UTC(2026, 0, 1);
const FUTURE_RESET_SECONDS = 1798761600;
const ACCOUNT_INPUT = { account: "amd-tokenlab" };
const DEFAULT_ENDPOINT = "https://api.tokenlab.amd.com/v1";

let spy: FetchSpy | null = null;
let clock: ReturnType<typeof freezeClock> | null = null;

function budgetHeaders(resetSeconds: number = FUTURE_RESET_SECONDS): Record<string, string> {
	return {
		"x-ratelimit-limit-user-budget-usd": "5",
		"x-ratelimit-used-user-budget-usd": "1.25",
		"x-ratelimit-remaining-user-budget-usd": "3.75",
		"x-ratelimit-reset-user-budget-usd": String(resetSeconds),
		"x-ratelimit-limit-user-rpm": "30",
		"x-ratelimit-remaining-user-rpm": "29",
	};
}

function budgetReply(resetSeconds: number = FUTURE_RESET_SECONDS): CannedReply {
	return { status: 200, body: {}, headers: budgetHeaders(resetSeconds) };
}

beforeEach(async () => {
	storage.setup();
	await clearCachedUsage();
	process.env.TOKENLAB_PROBE_MODEL = "MiniCPM5-2B";
	clock = freezeClock(CLOCK_START_MS);
	spy = null;
});

afterEach(async () => {
	spy?.restore();
	spy = null;
	clock?.restore();
	clock = null;
	await clearCachedUsage();
	storage.teardown();
});

describe("listAccounts", () => {
	test("returns no accounts before a key is connected", async () => {
		expect(await listAccounts({ kind: "global" })).toEqual([]);
	});

	test("returns the single account in global scope", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		expect(await listAccounts({ kind: "global" })).toEqual([
			{
				key: "amd-tokenlab-usage",
				label: "AMD Token Lab",
				input: { account: "amd-tokenlab" },
			},
		]);
	});

	test("matches session scopes only for amd-tokenlab models", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		expect(
			await listAccounts({
				kind: "session",
				provider: "acp",
				model: "amd-tokenlab/MiniCPM5-2B",
				env: {},
			}),
		).toHaveLength(1);
		expect(
			await listAccounts({
				kind: "session",
				provider: "acp",
				model: "anthropic/claude",
				env: {},
			}),
		).toEqual([]);
		expect(await listAccounts({ kind: "session", provider: "acp", env: {} })).toEqual([]);
	});
});

describe("fetchReport", () => {
	test("returns an error report for invalid input", async () => {
		const report = await fetchReport({ account: "other" });
		expect(report.status).toBe("error");
		if (report.status === "error") expect(report.error.length).toBeGreaterThan(0);
	});

	test("returns an error report when no key is connected", async () => {
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(report).toEqual({ status: "error", error: "AMD Token Lab key is not connected" });
	});

	test("builds the report from one probe and persists the snapshot", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply()]);
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(1);
		expect(spy.calls[0]?.url).toBe(`${DEFAULT_ENDPOINT}/chat/completions`);
		expect(report.status).toBe("available");
		if (report.status !== "available") return;
		expect(report.observedAt).toBeUndefined();
		expect(report.windows).toHaveLength(1);
		expect(report.windows[0]).toMatchObject({
			id: "points-budget",
			label: "Points budget",
			shortLabel: "pts",
			summary: true,
			usedPct: 25,
			resetsAt: new Date(FUTURE_RESET_SECONDS * 1000).toISOString(),
			tone: "ok",
		});
		expect(report.balances).toEqual([
			{
				id: "points-budget-balance",
				label: "Points budget",
				used: 1.25,
				remaining: 3.75,
				limit: 5,
				unit: "credits",
				resetsAt: new Date(FUTURE_RESET_SECONDS * 1000).toISOString(),
				tone: "ok",
			},
		]);
		expect(report.details).toEqual([{ id: "rpm", label: "Requests per minute", value: "29 of 30 remaining" }]);

		const snapshot = await readSnapshot();
		expect(snapshot).toEqual({
			fingerprint: hashAccountKey("tl-key-a"),
			endpoint: DEFAULT_ENDPOINT,
			observedAt: new Date(CLOCK_START_MS).toISOString(),
			report,
		});
		const info = await Bun.file(snapshotPath()).exists();
		expect(info).toBe(true);
	});

	test("reports the rpm limit alone when the remaining count is missing", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		const headers = budgetHeaders();
		delete headers["x-ratelimit-remaining-user-rpm"];
		spy = installFetchSpy([{ status: 200, body: {}, headers }]);
		const report = await fetchReport(ACCOUNT_INPUT);
		if (report.status !== "available") throw new Error("expected available report");
		expect(report.details).toEqual([{ id: "rpm", label: "Requests per minute", value: "30 limit" }]);
	});

	test("memoizes a successful reading for five minutes", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), budgetReply()]);
		const first = await fetchReport(ACCOUNT_INPUT);
		const second = await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(1);
		expect(second).toEqual(first);
		clock?.advance(4 * 60 * 1000);
		await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(1);
		clock?.advance(2 * 60 * 1000);
		await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(2);
	});

	test("deduplicates concurrent fetches into one in-flight probe", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		let releaseGate: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			releaseGate = resolve;
		});
		spy = installFetchSpy([{ ...budgetReply(), waitFor: gate }]);
		const first = fetchReport(ACCOUNT_INPUT);
		const second = fetchReport(ACCOUNT_INPUT);
		while ((spy?.calls.length ?? 0) === 0) await new Promise((resolve) => setTimeout(resolve, 0));
		releaseGate();
		const reports = await Promise.all([first, second]);
		expect(spy.calls).toHaveLength(1);
		expect(reports[0]?.status).toBe("available");
		expect(reports[1]).toEqual(reports[0]);
	});

	test("memoizes missing budget headers for sixty seconds before re-probing", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([{ status: 200, body: {} }, budgetReply()]);
		const first = await fetchReport(ACCOUNT_INPUT);
		expect(first).toEqual({ status: "error", error: "AMD Token Lab returned no budget headers" });
		expect(spy.calls).toHaveLength(1);
		clock?.advance(59 * 1000);
		expect(await fetchReport(ACCOUNT_INPUT)).toEqual(first);
		expect(spy.calls).toHaveLength(1);
		clock?.advance(2 * 1000);
		const third = await fetchReport(ACCOUNT_INPUT);
		expect(third.status).toBe("available");
		expect(spy.calls).toHaveLength(2);
	});

	test("memoizes rate-limit failures for sixty seconds", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([
			{ status: 429, body: { error: { message: "RPM exceeded" } }, headers: { "Retry-After": "30" } },
			budgetReply(),
		]);
		const first = await fetchReport(ACCOUNT_INPUT);
		expect(first).toEqual({ status: "error", error: "HTTP 429: RPM exceeded" });
		clock?.advance(30 * 1000);
		await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(1);
		clock?.advance(31 * 1000);
		const third = await fetchReport(ACCOUNT_INPUT);
		expect(third.status).toBe("available");
		expect(spy.calls).toHaveLength(2);
	});

	test("never caches authentication rejections", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([
			{ status: 401, body: { error: { message: "invalid_api_key" } } },
			{ status: 401, body: { error: { message: "invalid_api_key" } } },
		]);
		const first = await fetchReport(ACCOUNT_INPUT);
		expect(first).toEqual({ status: "unavailable", problem: { kind: "rejected", status: 401 } });
		const second = await fetchReport(ACCOUNT_INPUT);
		expect(second).toEqual(first);
		expect(spy.calls).toHaveLength(2);
	});

	test("reports an expired access period when the snapshot reset is in the past", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		const shortResetSeconds = Math.floor(CLOCK_START_MS / 1000) + 60;
		spy = installFetchSpy([budgetReply(shortResetSeconds), { status: 401, body: { error: { message: "invalid_api_key" } } }]);
		await fetchReport(ACCOUNT_INPUT);
		clock?.advance(6 * 60 * 1000);
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(report).toEqual({
			status: "unavailable",
			problem: { kind: "expired", expiresAt: new Date(shortResetSeconds * 1000).toISOString() },
		});
		expect(spy.calls).toHaveLength(2);
	});

	test("does not serve a snapshot whose reset passed during a failed refresh", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		const shortResetSeconds = Math.floor(CLOCK_START_MS / 1000) + 60;
		spy = installFetchSpy([budgetReply(shortResetSeconds), { status: 503, body: { error: { message: "down" } } }]);
		await fetchReport(ACCOUNT_INPUT);
		clock?.advance(6 * 60 * 1000);
		expect(await fetchReport(ACCOUNT_INPUT)).toEqual({ status: "error", error: "HTTP 503: down" });
	});

	test("reports a 403 as rejected while the snapshot reset is still ahead", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), { status: 403, body: { error: { message: "access period ended" } } }]);
		await fetchReport(ACCOUNT_INPUT);
		clock?.advance(6 * 60 * 1000);
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(report).toEqual({ status: "unavailable", problem: { kind: "rejected", status: 403 } });
		expect(spy.calls).toHaveLength(2);
	});

	test("serves the snapshot with observedAt on a failed refresh within twelve hours", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), { status: 503, body: { error: { message: "down" } } }]);
		const first = await fetchReport(ACCOUNT_INPUT);
		if (first.status !== "available") throw new Error("expected available report");
		const observedAt = new Date(CLOCK_START_MS).toISOString();
		clock?.advance(6 * 60 * 1000);
		const stale = await fetchReport(ACCOUNT_INPUT);
		expect(stale).toEqual({ ...first, observedAt });
		expect(spy.calls).toHaveLength(2);
		await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(2);
	});

	test("serves the snapshot on network failures", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), { throws: new TypeError("fetch failed") }]);
		const first = await fetchReport(ACCOUNT_INPUT);
		if (first.status !== "available") throw new Error("expected available report");
		clock?.advance(6 * 60 * 1000);
		const stale = await fetchReport(ACCOUNT_INPUT);
		expect(stale).toEqual({ ...first, observedAt: new Date(CLOCK_START_MS).toISOString() });
	});

	test("returns an error once the snapshot is older than twelve hours", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), { status: 503, body: { error: { message: "down" } } }, { status: 503, body: { error: { message: "down" } } }]);
		await fetchReport(ACCOUNT_INPUT);
		clock?.advance(13 * 60 * 60 * 1000);
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(report).toEqual({ status: "error", error: "HTTP 503: down" });
		expect(spy.calls).toHaveLength(2);
	});

	test("ignores a snapshot recorded for another key", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), { status: 503, body: { error: { message: "down" } } }]);
		await fetchReport(ACCOUNT_INPUT);
		await saveCredential({ apiKey: "tl-key-b", storedAt: 2 });
		clock?.advance(6 * 60 * 1000);
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(report).toEqual({ status: "error", error: "HTTP 503: down" });
		expect(spy.calls).toHaveLength(2);
	});

	test("ignores a snapshot recorded for another endpoint", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), { status: 503, body: { error: { message: "down" } } }]);
		await fetchReport(ACCOUNT_INPUT);
		clock?.advance(6 * 60 * 1000);
		process.env.TOKENLAB_BASE_URL = "https://alt.example/v1";
		const report = await fetchReport(ACCOUNT_INPUT);
		expect(report).toEqual({ status: "error", error: "HTTP 503: down" });
		expect(spy.calls[1]?.url).toBe("https://alt.example/v1/chat/completions");
	});

	test("clearCachedUsage drops the memo and the snapshot", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		spy = installFetchSpy([budgetReply(), budgetReply()]);
		await fetchReport(ACCOUNT_INPUT);
		expect(await readSnapshot()).not.toBeNull();
		await clearCachedUsage();
		expect(await readSnapshot()).toBeNull();
		await fetchReport(ACCOUNT_INPUT);
		expect(spy.calls).toHaveLength(2);
	});

	test("does not write a snapshot from a probe in flight during clearCachedUsage", async () => {
		await saveCredential({ apiKey: "tl-key-a", storedAt: 1 });
		let releaseGate: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			releaseGate = resolve;
		});
		spy = installFetchSpy([{ ...budgetReply(), waitFor: gate }]);
		const pending = fetchReport(ACCOUNT_INPUT);
		while ((spy?.calls.length ?? 0) === 0) await new Promise((resolve) => setTimeout(resolve, 0));
		await clearCachedUsage();
		releaseGate();
		expect((await pending).status).toBe("available");
		expect(await readSnapshot()).toBeNull();
	});
});
