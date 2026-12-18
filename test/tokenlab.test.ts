import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	chooseProbeModel,
	parseBudgetHeaders,
	parseCatalog,
	probeBudget,
	resolveProbeModel,
	TokenLabError,
	tokenLabBaseUrl,
} from "../server/tokenlab.ts";
import { createStorageFixture, installFetchSpy, type FetchSpy } from "./helpers.ts";

const storage = createStorageFixture();
let spy: FetchSpy | null = null;

beforeEach(() => {
	storage.setup();
	spy = null;
});

afterEach(() => {
	spy?.restore();
	spy = null;
	storage.teardown();
});

describe("parseBudgetHeaders", () => {
	test("reads budget and rpm headers case-insensitively", () => {
		const headers = new Headers({
			"X-RateLimit-Limit-User-Budget-USD": "5.00",
			"X-RateLimit-Used-User-Budget-USD": "1.25",
			"X-RateLimit-Remaining-User-Budget-USD": "3.75",
			"X-RateLimit-Reset-User-Budget-USD": "1798761600",
			"X-RateLimit-Limit-User-RPM": "30",
			"X-RateLimit-Remaining-User-RPM": "29",
		});
		expect(parseBudgetHeaders(headers)).toEqual({
			limit: 5,
			used: 1.25,
			remaining: 3.75,
			resetsAt: new Date(1798761600 * 1000).toISOString(),
			rpmLimit: 30,
			rpmRemaining: 29,
		});
	});

	test("derives used from remaining when used is missing", () => {
		const reading = parseBudgetHeaders(
			new Headers({
				"x-ratelimit-limit-user-budget-usd": "5",
				"x-ratelimit-remaining-user-budget-usd": "3.5",
			}),
		);
		expect(reading?.used).toBe(1.5);
		expect(reading?.remaining).toBe(3.5);
	});

	test("derives remaining from used when remaining is missing", () => {
		const reading = parseBudgetHeaders(
			new Headers({
				"x-ratelimit-limit-user-budget-usd": "5",
				"x-ratelimit-used-user-budget-usd": "2",
			}),
		);
		expect(reading?.used).toBe(2);
		expect(reading?.remaining).toBe(3);
	});

	test("clamps remaining to zero when used exceeds the limit", () => {
		const reading = parseBudgetHeaders(
			new Headers({
				"x-ratelimit-limit-user-budget-usd": "5",
				"x-ratelimit-used-user-budget-usd": "5.02",
			}),
		);
		expect(reading?.remaining).toBe(0);
	});

	test("returns null when the limit is missing or not positive", () => {
		expect(
			parseBudgetHeaders(new Headers({ "x-ratelimit-used-user-budget-usd": "1" })),
		).toBeNull();
		expect(
			parseBudgetHeaders(
				new Headers({
					"x-ratelimit-limit-user-budget-usd": "0",
					"x-ratelimit-used-user-budget-usd": "1",
				}),
			),
		).toBeNull();
	});

	test("returns null when both used and remaining are missing", () => {
		expect(parseBudgetHeaders(new Headers({ "x-ratelimit-limit-user-budget-usd": "5" }))).toBeNull();
	});

	test("leaves optional fields null when their headers are absent or invalid", () => {
		const reading = parseBudgetHeaders(
			new Headers({
				"x-ratelimit-limit-user-budget-usd": "5",
				"x-ratelimit-used-user-budget-usd": "2",
				"x-ratelimit-reset-user-budget-usd": "not-a-number",
				"x-ratelimit-limit-user-rpm": "30",
			}),
		);
		expect(reading?.resetsAt).toBeNull();
		expect(reading?.rpmLimit).toBe(30);
		expect(reading?.rpmRemaining).toBeNull();
	});
});

describe("parseCatalog", () => {
	test("extracts model ids and output modalities", () => {
		const models = parseCatalog({
			data: [
				{ id: "MiniCPM5-2B", architecture: { output_modalities: ["text"] } },
				{ id: "Clef", architecture: { output_modalities: ["decision"] } },
				{ id: "no-architecture" },
				{ id: "" },
				null,
				{ id: "broken-modalities", architecture: { output_modalities: "text" } },
			],
		});
		expect(models).toEqual([
			{ id: "MiniCPM5-2B", outputModalities: ["text"] },
			{ id: "Clef", outputModalities: ["decision"] },
			{ id: "no-architecture", outputModalities: null },
			{ id: "broken-modalities", outputModalities: null },
		]);
	});

	test("returns null for a malformed catalogue", () => {
		expect(parseCatalog(null)).toBeNull();
		expect(parseCatalog({})).toBeNull();
		expect(parseCatalog({ data: "nope" })).toBeNull();
	});
});

describe("chooseProbeModel", () => {
	test("prefers the ordered cheap models", () => {
		expect(
			chooseProbeModel([
				{ id: "Gemma-4-31B-IT", outputModalities: ["text"] },
				{ id: "Qwen3.8-27B", outputModalities: ["text"] },
				{ id: "MiniCPM-V-4.7-1B", outputModalities: ["text"] },
			]),
		).toBe("MiniCPM-V-4.7-1B");
		expect(
			chooseProbeModel([
				{ id: "Qwen3.8-27B", outputModalities: ["text"] },
				{ id: "Gemma-4-31B-IT", outputModalities: ["text"] },
			]),
		).toBe("Gemma-4-31B-IT");
	});

	test("excludes decision, audio/OCR and non-text models", () => {
		expect(
			chooseProbeModel([
				{ id: "Clef", outputModalities: ["text"] },
				{ id: "d3", outputModalities: ["text"] },
				{ id: "d3-flash", outputModalities: ["text"] },
				{ id: "custom-decision", outputModalities: ["decision"] },
				{ id: "embedder", outputModalities: ["embedding"] },
			]),
		).toBe("MiniCPM5-2B");
	});

	test("uses the first chat-capable model when no preferred model is visible", () => {
		expect(
			chooseProbeModel([
				{ id: "Clef", outputModalities: ["decision"] },
				{ id: "first-chat", outputModalities: ["text"] },
				{ id: "second-chat", outputModalities: ["text"] },
			]),
		).toBe("first-chat");
	});

	test("falls back to MiniCPM5-2B when the catalogue has no chat models", () => {
		expect(chooseProbeModel([])).toBe("MiniCPM5-2B");
		expect(chooseProbeModel([{ id: "Clef", outputModalities: ["decision"] }])).toBe("MiniCPM5-2B");
	});
});

describe("resolveProbeModel", () => {
	test("honours TOKENLAB_PROBE_MODEL without contacting the gateway", async () => {
		process.env.TOKENLAB_PROBE_MODEL = "custom-model";
		spy = installFetchSpy();
		expect(await resolveProbeModel("tl-key")).toBe("custom-model");
		expect(spy.calls).toHaveLength(0);
	});

	test("uses the stored probe model without contacting the gateway", async () => {
		spy = installFetchSpy();
		expect(await resolveProbeModel("tl-key", "Stored-Model")).toBe("Stored-Model");
		expect(spy.calls).toHaveLength(0);
	});

	test("reads the visible catalogue with the bearer key", async () => {
		spy = installFetchSpy([
			{
				status: 200,
				body: { data: [{ id: "MiniCPM5-2B", architecture: { output_modalities: ["text"] } }] },
			},
		]);
		expect(await resolveProbeModel("tl-key")).toBe("MiniCPM5-2B");
		expect(spy.calls).toHaveLength(1);
		expect(spy.calls[0]?.url).toBe("https://api.tokenlab.amd.com/v1/models");
		expect(spy.calls[0]?.method).toBe("GET");
		expect(spy.calls[0]?.headers.authorization).toBe("Bearer tl-key");
	});

	test("falls back to MiniCPM5-2B when the catalogue fails non-auth", async () => {
		spy = installFetchSpy([{ status: 500, body: { error: { message: "boom" } } }]);
		expect(await resolveProbeModel("tl-key")).toBe("MiniCPM5-2B");
	});

	test("rethrows authentication failures from the catalogue", async () => {
		spy = installFetchSpy([{ status: 401, body: { error: { message: "invalid_api_key" } } }]);
		const error = await resolveProbeModel("tl-key").catch((cause) => cause);
		expect(error).toBeInstanceOf(TokenLabError);
		expect((error as TokenLabError).status).toBe(401);
	});
});

describe("probeBudget", () => {
	test("sends the one-token chat completion with the expected shape", async () => {
		process.env.TOKENLAB_PROBE_MODEL = "MiniCPM5-2B";
		spy = installFetchSpy([
			{
				status: 200,
				body: {},
				headers: {
					"x-ratelimit-limit-user-budget-usd": "5",
					"x-ratelimit-used-user-budget-usd": "1",
					"x-ratelimit-remaining-user-budget-usd": "4",
					"x-ratelimit-reset-user-budget-usd": "1798761600",
					"x-ratelimit-limit-user-rpm": "30",
					"x-ratelimit-remaining-user-rpm": "29",
				},
			},
		]);
		const reading = await probeBudget("tl-secret");
		expect(spy.calls).toHaveLength(1);
		expect(spy.calls[0]?.url).toBe("https://api.tokenlab.amd.com/v1/chat/completions");
		expect(spy.calls[0]?.method).toBe("POST");
		expect(spy.calls[0]?.headers.authorization).toBe("Bearer tl-secret");
		expect(spy.calls[0]?.headers["content-type"]).toBe("application/json");
		expect(spy.calls[0]?.body).toEqual({
			model: "MiniCPM5-2B",
			messages: [{ role: "user", content: "hi" }],
			max_tokens: 1,
			stream: false,
		});
		expect(reading).toEqual({
			limit: 5,
			used: 1,
			remaining: 4,
			resetsAt: new Date(1798761600 * 1000).toISOString(),
			rpmLimit: 30,
			rpmRemaining: 29,
		});
	});

	test("returns null when a 200 response carries no budget headers", async () => {
		process.env.TOKENLAB_PROBE_MODEL = "MiniCPM5-2B";
		spy = installFetchSpy([{ status: 200, body: {} }]);
		expect(await probeBudget("tl-secret")).toBeNull();
	});

	test("throws TokenLabError for auth and rate-limit responses", async () => {
		process.env.TOKENLAB_PROBE_MODEL = "MiniCPM5-2B";
		spy = installFetchSpy([
			{ status: 401, body: { error: { message: "invalid_api_key" } } },
			{ status: 403, body: { error: { message: "access period ended" } } },
			{ status: 429, body: { error: { message: "rate limit" } }, headers: { "Retry-After": "30" } },
		]);
		const authError = await probeBudget("tl-secret").catch((cause) => cause);
		expect(authError).toBeInstanceOf(TokenLabError);
		expect((authError as TokenLabError).status).toBe(401);
		expect((authError as TokenLabError).message).toBe("HTTP 401: invalid_api_key");

		const expiredError = await probeBudget("tl-secret").catch((cause) => cause);
		expect((expiredError as TokenLabError).status).toBe(403);

		const limitedError = await probeBudget("tl-secret").catch((cause) => cause);
		expect((limitedError as TokenLabError).status).toBe(429);
		expect((limitedError as TokenLabError).message).toBe("HTTP 429: rate limit");
	});

	test("handles plain-text upstream errors", async () => {
		process.env.TOKENLAB_PROBE_MODEL = "MiniCPM5-2B";
		spy = installFetchSpy([{ status: 503, body: "upstream down" }]);
		const error = await probeBudget("tl-secret").catch((cause) => cause);
		expect((error as TokenLabError).status).toBe(503);
		expect((error as TokenLabError).message).toContain("HTTP 503");
		expect((error as TokenLabError).message).toContain("upstream down");
	});

	test("wraps network failures in TokenLabError without a status", async () => {
		process.env.TOKENLAB_PROBE_MODEL = "MiniCPM5-2B";
		spy = installFetchSpy([{ throws: new TypeError("socket hang up") }]);
		const error = await probeBudget("tl-secret").catch((cause) => cause);
		expect(error).toBeInstanceOf(TokenLabError);
		expect((error as TokenLabError).status).toBeNull();
		expect((error as TokenLabError).message).toBe("Could not reach AMD Token Lab: socket hang up");
	});
});

describe("tokenLabBaseUrl", () => {
	test("trims trailing slashes from the configured base URL", () => {
		process.env.TOKENLAB_BASE_URL = "https://example.test/v1///";
		expect(tokenLabBaseUrl()).toBe("https://example.test/v1");
	});
});
