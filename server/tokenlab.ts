import { messageOf } from "../shared/format.ts";

const DEFAULT_BASE_URL = "https://api.tokenlab.amd.com/v1";
const FALLBACK_PROBE_MODEL = "MiniCPM5-2B";
const PREFERRED_PROBE_MODELS = ["MiniCPM5-2B", "MiniCPM-V-4.7-1B", "Gemma-4-31B-IT", "Qwen3.8-27B"];
const NON_CHAT_MODEL_IDS = new Set(["clef", "d3", "d3-flash"]);

const BUDGET_LIMIT_HEADER = "x-ratelimit-limit-user-budget-usd";
const BUDGET_USED_HEADER = "x-ratelimit-used-user-budget-usd";
const BUDGET_REMAINING_HEADER = "x-ratelimit-remaining-user-budget-usd";
const BUDGET_RESET_HEADER = "x-ratelimit-reset-user-budget-usd";
const RPM_LIMIT_HEADER = "x-ratelimit-limit-user-rpm";
const RPM_REMAINING_HEADER = "x-ratelimit-remaining-user-rpm";

export interface BudgetReading {
	limit: number;
	used: number | null;
	remaining: number | null;
	resetsAt: string | null;
	rpmLimit: number | null;
	rpmRemaining: number | null;
}

export interface CatalogModel {
	id: string;
	outputModalities: string[] | null;
}

export class TokenLabError extends Error {
	readonly status: number | null;

	constructor(message: string, status: number | null = null) {
		super(message);
		this.name = "TokenLabError";
		this.status = status;
	}
}

export function tokenLabBaseUrl(): string {
	const override = process.env.TOKENLAB_BASE_URL?.trim();
	const base = override && override.length > 0 ? override : DEFAULT_BASE_URL;
	return base.replace(/\/+$/, "");
}

function probeModelOverride(): string | null {
	const override = process.env.TOKENLAB_PROBE_MODEL?.trim();
	return override && override.length > 0 ? override : null;
}

function parseNonNegativeNumber(raw: string | null): number | null {
	if (raw === null) return null;
	const trimmed = raw.trim();
	if (trimmed.length === 0) return null;
	const value = Number(trimmed);
	if (!Number.isFinite(value) || value < 0) return null;
	return value;
}

function parsePositiveNumber(raw: string | null): number | null {
	const value = parseNonNegativeNumber(raw);
	if (value === null || value <= 0) return null;
	return value;
}

function parseResetInstant(raw: string | null): string | null {
	const epochSeconds = parsePositiveNumber(raw);
	if (epochSeconds === null) return null;
	return new Date(epochSeconds * 1000).toISOString();
}

export function parseBudgetHeaders(headers: Headers): BudgetReading | null {
	const limit = parsePositiveNumber(headers.get(BUDGET_LIMIT_HEADER));
	if (limit === null) return null;
	const used = parseNonNegativeNumber(headers.get(BUDGET_USED_HEADER));
	const remaining = parseNonNegativeNumber(headers.get(BUDGET_REMAINING_HEADER));
	if (used === null && remaining === null) return null;
	const resolvedUsed = used ?? (remaining === null ? 0 : limit - remaining);
	const resolvedRemaining = Math.max(0, remaining ?? limit - resolvedUsed);
	const rpmLimit = parsePositiveNumber(headers.get(RPM_LIMIT_HEADER));
	const rpmRemaining = rpmLimit === null ? null : parseNonNegativeNumber(headers.get(RPM_REMAINING_HEADER));
	return {
		limit,
		used: resolvedUsed,
		remaining: resolvedRemaining,
		resetsAt: parseResetInstant(headers.get(BUDGET_RESET_HEADER)),
		rpmLimit,
		rpmRemaining,
	};
}

export function parseCatalog(body: unknown): CatalogModel[] | null {
	if (typeof body !== "object" || body === null) return null;
	const data = (body as { data?: unknown }).data;
	if (!Array.isArray(data)) return null;
	const models: CatalogModel[] = [];
	for (const entry of data) {
		if (typeof entry !== "object" || entry === null) continue;
		const id = (entry as { id?: unknown }).id;
		if (typeof id !== "string" || id.length === 0) continue;
		models.push({ id, outputModalities: readOutputModalities((entry as { architecture?: unknown }).architecture) });
	}
	return models;
}

function readOutputModalities(architecture: unknown): string[] | null {
	if (typeof architecture !== "object" || architecture === null) return null;
	const modalities = (architecture as { output_modalities?: unknown }).output_modalities;
	if (!Array.isArray(modalities)) return null;
	return modalities.filter((value): value is string => typeof value === "string");
}

function isChatModel(model: CatalogModel): boolean {
	if (NON_CHAT_MODEL_IDS.has(model.id.toLowerCase())) return false;
	if (model.outputModalities === null) return true;
	if (model.outputModalities.includes("decision")) return false;
	return model.outputModalities.includes("text");
}

export function chooseProbeModel(models: readonly CatalogModel[]): string {
	const chatModels = models.filter(isChatModel);
	for (const preferredId of PREFERRED_PROBE_MODELS) {
		if (chatModels.some((model) => model.id === preferredId)) return preferredId;
	}
	return chatModels[0]?.id ?? FALLBACK_PROBE_MODEL;
}

async function sendRequest(url: string, init: RequestInit): Promise<Response> {
	try {
		return await fetch(url, init);
	} catch (cause) {
		throw new TokenLabError(`Could not reach AMD Token Lab: ${messageOf(cause)}`);
	}
}

async function upstreamMessage(response: Response): Promise<string | undefined> {
	let text: string;
	try {
		text = await response.text();
	} catch {
		return undefined;
	}
	if (text.trim().length === 0) return undefined;
	try {
		const parsed = JSON.parse(text) as { error?: { message?: unknown } | string; message?: unknown };
		if (typeof parsed.error === "string") return parsed.error;
		if (typeof parsed.error === "object" && parsed.error !== null && typeof parsed.error.message === "string") return parsed.error.message;
		if (typeof parsed.message === "string") return parsed.message;
	} catch {
		return text.slice(0, 200);
	}
	return text.slice(0, 200);
}

async function errorForResponse(response: Response): Promise<TokenLabError> {
	const detail = await upstreamMessage(response);
	const message = detail === undefined ? `HTTP ${response.status}` : `HTTP ${response.status}: ${detail}`;
	return new TokenLabError(message, response.status);
}

export async function fetchCatalog(apiKey: string): Promise<CatalogModel[]> {
	const response = await sendRequest(`${tokenLabBaseUrl()}/models`, {
		method: "GET",
		headers: {
			Authorization: `Bearer ${apiKey}`,
			Accept: "application/json",
		},
	});
	if (!response.ok) throw await errorForResponse(response);
	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new TokenLabError("Unexpected AMD Token Lab model catalogue response");
	}
	const models = parseCatalog(body);
	if (models === null) throw new TokenLabError("Unexpected AMD Token Lab model catalogue response");
	return models;
}

export async function resolveProbeModel(apiKey: string, storedModel?: string | null): Promise<string> {
	const override = probeModelOverride();
	if (override !== null) return override;
	if (storedModel !== undefined && storedModel !== null && storedModel.length > 0) return storedModel;
	try {
		const models = await fetchCatalog(apiKey);
		return chooseProbeModel(models);
	} catch (cause) {
		if (cause instanceof TokenLabError && (cause.status === 401 || cause.status === 403)) throw cause;
		return FALLBACK_PROBE_MODEL;
	}
}

export async function probeBudget(apiKey: string, storedModel?: string | null): Promise<BudgetReading | null> {
	const model = await resolveProbeModel(apiKey, storedModel);
	const response = await sendRequest(`${tokenLabBaseUrl()}/chat/completions`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${apiKey}`,
			"Content-Type": "application/json",
			Accept: "application/json",
		},
		body: JSON.stringify({
			model,
			messages: [{ role: "user", content: "hi" }],
			max_tokens: 1,
			stream: false,
		}),
	});
	if (!response.ok) throw await errorForResponse(response);
	await response.text().catch(() => "");
	return parseBudgetHeaders(response.headers);
}
