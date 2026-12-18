import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface CannedReply {
	status?: number;
	body?: unknown;
	headers?: Record<string, string>;
	throws?: Error;
	waitFor?: Promise<unknown>;
}

export interface RecordedCall {
	url: string;
	method: string;
	headers: Record<string, string>;
	body: unknown;
}

export interface FetchSpy {
	readonly calls: RecordedCall[];
	queue: CannedReply[];
	restore: () => void;
}

function readHeaders(headers: RequestInit["headers"]): Record<string, string> {
	const normalized: Record<string, string> = {};
	if (headers === undefined) return normalized;
	if (headers instanceof Headers) {
		headers.forEach((value, key) => {
			normalized[key.toLowerCase()] = value;
		});
		return normalized;
	}
	if (Array.isArray(headers)) {
		for (const [key, value] of headers) normalized[key.toLowerCase()] = value;
		return normalized;
	}
	for (const [key, value] of Object.entries(headers)) normalized[key.toLowerCase()] = String(value);
	return normalized;
}

export function installFetchSpy(initial: CannedReply[] = []): FetchSpy {
	const originalFetch = globalThis.fetch;
	const calls: RecordedCall[] = [];
	const spy: FetchSpy = {
		calls,
		queue: [...initial],
		restore: () => {
			globalThis.fetch = originalFetch;
		},
	};
	globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
		const headers = readHeaders(init?.headers);
		let body: unknown;
		if (typeof init?.body === "string") {
			try {
				body = JSON.parse(init.body);
			} catch {
				body = init.body;
			}
		}
		calls.push({ url, method: init?.method ?? "GET", headers, body });
		const reply = spy.queue.shift();
		if (reply === undefined) throw new Error(`Unexpected fetch to ${url}`);
		if (reply.waitFor !== undefined) await reply.waitFor;
		if (reply.throws !== undefined) throw reply.throws;
		const rawBody =
			reply.body === undefined ? "" : typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
		return new Response(rawBody, {
			status: reply.status ?? 200,
			headers: { "Content-Type": "application/json", ...(reply.headers ?? {}) },
		});
	}) as typeof fetch;
	return spy;
}

export function createStorageFixture() {
	let directory = "";
	return {
		setup() {
			directory = mkdtempSync(join(tmpdir(), "amd-tokenlab-usage-test-"));
			process.env.XDG_DATA_HOME = directory;
			delete process.env.TOKENLAB_BASE_URL;
			delete process.env.TOKENLAB_PROBE_MODEL;
		},
		teardown() {
			if (directory.length > 0) rmSync(directory, { recursive: true, force: true });
			directory = "";
			delete process.env.XDG_DATA_HOME;
			delete process.env.TOKENLAB_BASE_URL;
			delete process.env.TOKENLAB_PROBE_MODEL;
		},
		get dir() {
			return directory;
		},
	};
}

export interface FrozenClock {
	now(): number;
	advance(ms: number): void;
	restore(): void;
}

export function freezeClock(startMs: number): FrozenClock {
	const originalNow = Date.now;
	let current = startMs;
	Date.now = () => current;
	return {
		now: () => current,
		advance(ms) {
			current += ms;
		},
		restore() {
			Date.now = originalNow;
		},
	};
}
