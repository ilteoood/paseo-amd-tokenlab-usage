import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import contribute from "../index.server.ts";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { disconnectApiKey, readConnectState, saveApiKey } from "../server/connect.ts";
import { loadCredential, saveCredential } from "../server/cred.ts";
import { readSnapshot, writeSnapshot } from "../server/snapshot.ts";
import {
	disconnectConnectRpc,
	saveKeyRpc,
	statusConnectRpc,
} from "../shared/connect.ts";
import { createStorageFixture, freezeClock, installFetchSpy, type FetchSpy } from "./helpers.ts";

const storage = createStorageFixture();
let spy: FetchSpy | null = null;
let clock: ReturnType<typeof freezeClock> | null = null;

function clockNow(): number {
	return clock === null ? 0 : clock.now();
}

beforeEach(() => {
	storage.setup();
	spy = null;
	clock = freezeClock(Date.UTC(2026, 0, 1));
});

afterEach(() => {
	spy?.restore();
	spy = null;
	clock?.restore();
	clock = null;
	storage.teardown();
});

const CATALOG = {
	data: [{ id: "MiniCPM5-2B", architecture: { output_modalities: ["text"] } }],
};

describe("connect flow", () => {
	test("reports idle when no key is stored", async () => {
		expect(await readConnectState()).toEqual({ status: "idle" });
	});

	test("validates the key against the catalogue and stores it", async () => {
		spy = installFetchSpy([{ status: 200, body: CATALOG }]);
		await saveApiKey("tl-key");
		expect(spy.calls).toHaveLength(1);
		expect(spy.calls[0]?.url).toBe("https://api.tokenlab.amd.com/v1/models");
		expect(spy.calls[0]?.method).toBe("GET");
		expect(spy.calls[0]?.headers.authorization).toBe("Bearer tl-key");
		expect(await loadCredential()).toEqual({ apiKey: "tl-key", storedAt: clockNow(), probeModel: "MiniCPM5-2B" });
		expect(await readConnectState()).toEqual({ status: "connected" });
	});

	test("clears the cached snapshot when a key is saved", async () => {
		await writeSnapshot({
			fingerprint: "old-key",
			endpoint: "https://api.tokenlab.amd.com/v1",
			observedAt: new Date(clockNow()).toISOString(),
			report: { status: "available", windows: [], balances: [] },
		});
		spy = installFetchSpy([{ status: 200, body: CATALOG }]);
		await saveApiKey("tl-key");
		expect(await readSnapshot()).toBeNull();
	});

	test("rejects a 401 key without saving it", async () => {
		spy = installFetchSpy([{ status: 401, body: { error: { message: "invalid_api_key" } } }]);
		const error = await saveApiKey("tl-bad").catch((cause) => cause);
		expect(error).toBeInstanceOf(Error);
		expect((error as Error).message).toBe("Key rejected by AMD Token Lab");
		expect(await loadCredential()).toBeNull();
	});

	test("rejects a 403 key as an ended access period", async () => {
		spy = installFetchSpy([{ status: 403, body: { error: { message: "access period ended" } } }]);
		const error = await saveApiKey("tl-expired").catch((cause) => cause);
		expect((error as Error).message).toBe("Access period ended");
		expect(await loadCredential()).toBeNull();
	});

	test("surfaces upstream rate limits and outages without saving", async () => {
		spy = installFetchSpy([
			{ status: 429, body: { error: { message: "too many requests" } } },
			{ status: 503, body: { error: { message: "service unavailable" } } },
		]);
		const limited = await saveApiKey("tl-key").catch((cause) => cause);
		expect((limited as Error).message).toBe("HTTP 429: too many requests");
		const outage = await saveApiKey("tl-key").catch((cause) => cause);
		expect((outage as Error).message).toBe("HTTP 503: service unavailable");
		expect(await loadCredential()).toBeNull();
	});

	test("surfaces network failures without saving", async () => {
		spy = installFetchSpy([{ throws: new TypeError("connection refused") }]);
		const error = await saveApiKey("tl-key").catch((cause) => cause);
		expect((error as Error).message).toBe("Could not reach AMD Token Lab: connection refused");
		expect(await loadCredential()).toBeNull();
	});

	test("disconnect clears both the credential and the cached snapshot", async () => {
		await saveCredential({ apiKey: "tl-key", storedAt: 1 });
		await writeSnapshot({
			fingerprint: "fp",
			endpoint: "https://api.tokenlab.amd.com/v1",
			observedAt: new Date(clockNow()).toISOString(),
			report: { status: "available", windows: [], balances: [] },
		});
		await disconnectApiKey();
		expect(await loadCredential()).toBeNull();
		expect(await readSnapshot()).toBeNull();
		expect(await readConnectState()).toEqual({ status: "idle" });
		await disconnectApiKey();
	});
});

describe("server entry wiring", () => {
	test("registers the usage source and the connect RPC handlers", async () => {
		const handlers = new Map<string, (input: unknown) => Promise<unknown>>();
		let registeredSourceId = "";
		const server = {
			registerUsageSource(source: { id: string }) {
				registeredSourceId = source.id;
			},
			handle(contract: { name: string }, handler: (input: unknown) => Promise<unknown>) {
				handlers.set(contract.name, handler);
			},
		} as unknown as PluginServerContext;

		contribute(server);
		expect(registeredSourceId).toBe("amd-tokenlab-usage");
		expect(handlers.has(statusConnectRpc.name)).toBe(true);
		expect(handlers.has(saveKeyRpc.name)).toBe(true);
		expect(handlers.has(disconnectConnectRpc.name)).toBe(true);

		spy = installFetchSpy([{ status: 200, body: CATALOG }]);
		const statusHandler = handlers.get(statusConnectRpc.name);
		const saveHandler = handlers.get(saveKeyRpc.name);
		const disconnectHandler = handlers.get(disconnectConnectRpc.name);
		expect(await statusHandler?.({})).toEqual({ status: "idle" });
		expect(await saveHandler?.({ apiKey: "tl-key" })).toEqual({ ok: true });
		expect(await statusHandler?.({})).toEqual({ status: "connected" });
		expect(await disconnectHandler?.({})).toEqual({ ok: true });
		expect(await statusHandler?.({})).toEqual({ status: "idle" });
	});
});
