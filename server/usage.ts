import type { UsageAccount, UsageBalance, UsageDetail, UsageReport, UsageScope, UsageSourceRegistration } from "@getpaseo/plugin/server/usage";
import { hashAccountKey, toneFromUsedPct, unavailable, usedPctOf, windowFromUsedPct } from "@getpaseo/plugin/server/usage";
import { messageOf } from "../shared/format.ts";
import { usageAccountInputSchema } from "../shared/schema.ts";
import { loadCredential } from "./cred.ts";
import { clearSnapshot, readSnapshot, writeSnapshot, type AvailableUsageReport, type StoredSnapshot } from "./snapshot.ts";
import { probeBudget, TokenLabError, tokenLabBaseUrl, type BudgetReading } from "./tokenlab.ts";

const SUCCESS_TTL_MS = 5 * 60 * 1000;
const FAILURE_COOLDOWN_MS = 60 * 1000;
const SNAPSHOT_TTL_MS = 12 * 60 * 60 * 1000;
const ACCOUNT_KEY = "amd-tokenlab-usage";
const ACCOUNT_LABEL = "AMD Token Lab";
const PROVIDER_PREFIX = "amd-tokenlab/";
const WINDOW_ID = "points-budget";
const BALANCE_ID = "points-budget-balance";

interface CachedReport {
	at: number;
	report: UsageReport;
}

const inFlight = new Map<string, Promise<UsageReport>>();
const successCache = new Map<string, CachedReport>();
const failureCooldown = new Map<string, CachedReport>();
let cacheEpoch = 0;

function cacheKey(fingerprint: string, endpoint: string): string {
	return `${endpoint}|${fingerprint}`;
}

function scopeMatches(scope: UsageScope): boolean {
	if (scope.kind === "global") return true;
	return scope.model?.startsWith(PROVIDER_PREFIX) === true;
}

export async function listAccounts(scope: UsageScope): Promise<UsageAccount[]> {
	const credential = await loadCredential();
	if (credential === null || !scopeMatches(scope)) return [];
	return [
		{
			key: ACCOUNT_KEY,
			label: ACCOUNT_LABEL,
			input: { account: "amd-tokenlab" },
		},
	];
}

function buildAvailableReport(reading: BudgetReading): AvailableUsageReport {
	const usedPct = usedPctOf(reading.used, reading.limit);
	const tone = toneFromUsedPct(usedPct);
	const window = windowFromUsedPct({
		id: WINDOW_ID,
		label: "Points budget",
		shortLabel: "pts",
		summary: true,
		utilizationPct: usedPct,
		resetsAt: reading.resetsAt,
		tone,
	});
	const balance: UsageBalance = {
		id: BALANCE_ID,
		label: "Points budget",
		used: reading.used,
		remaining: reading.remaining,
		limit: reading.limit,
		unit: "credits",
		resetsAt: reading.resetsAt,
		tone,
	};
	const details: UsageDetail[] = [];
	if (reading.rpmLimit !== null) {
		const rpmValue = reading.rpmRemaining === null ? `${reading.rpmLimit} limit` : `${reading.rpmRemaining} of ${reading.rpmLimit} remaining`;
		details.push({ id: "rpm", label: "Requests per minute", value: rpmValue });
	}
	return {
		status: "available",
		windows: [window],
		balances: [balance],
		details,
	};
}

function attachObservedAt(report: AvailableUsageReport, observedAt: string): AvailableUsageReport {
	return { ...report, observedAt };
}

function reportResetInstant(report: AvailableUsageReport): string | null {
	for (const window of report.windows) {
		if (typeof window.resetsAt === "string") return window.resetsAt;
	}
	for (const balance of report.balances ?? []) {
		if (typeof balance.resetsAt === "string") return balance.resetsAt;
	}
	return null;
}

async function matchingSnapshot(fingerprint: string, endpoint: string): Promise<StoredSnapshot | null> {
	const snapshot = await readSnapshot().catch(() => null);
	if (snapshot === null) return null;
	if (snapshot.fingerprint !== fingerprint || snapshot.endpoint !== endpoint) return null;
	return snapshot;
}

async function freshSnapshot(fingerprint: string, endpoint: string): Promise<StoredSnapshot | null> {
	const snapshot = await matchingSnapshot(fingerprint, endpoint);
	if (snapshot === null) return null;
	const observedAtMs = Date.parse(snapshot.observedAt);
	if (!Number.isFinite(observedAtMs)) return null;
	if (Date.now() - observedAtMs > SNAPSHOT_TTL_MS) return null;
	const resetInstant = reportResetInstant(snapshot.report);
	if (resetInstant !== null) {
		const resetAtMs = Date.parse(resetInstant);
		if (Number.isFinite(resetAtMs) && resetAtMs <= Date.now()) return null;
	}
	return snapshot;
}

async function authFailureReport(status: number, fingerprint: string, endpoint: string): Promise<UsageReport> {
	const snapshot = await matchingSnapshot(fingerprint, endpoint);
	const resetInstant = snapshot === null ? null : reportResetInstant(snapshot.report);
	if (resetInstant !== null) {
		const resetAtMs = Date.parse(resetInstant);
		if (Number.isFinite(resetAtMs) && resetAtMs <= Date.now()) {
			return unavailable({ kind: "expired", expiresAt: resetInstant });
		}
	}
	return unavailable({ kind: "rejected", status });
}

async function rememberFailure(fingerprint: string, endpoint: string, cause: unknown, epoch: number): Promise<UsageReport> {
	const stale = await freshSnapshot(fingerprint, endpoint);
	const report: UsageReport = stale === null ? { status: "error", error: messageOf(cause) } : attachObservedAt(stale.report, stale.observedAt);
	if (epoch === cacheEpoch) failureCooldown.set(cacheKey(fingerprint, endpoint), { at: Date.now(), report });
	return report;
}

async function refresh(apiKey: string, probeModel: string | undefined, fingerprint: string, endpoint: string, epoch: number): Promise<UsageReport> {
	try {
		const reading = await probeBudget(apiKey, probeModel);
		if (reading === null) {
			return await rememberFailure(fingerprint, endpoint, new TokenLabError("AMD Token Lab returned no budget headers"), epoch);
		}
		const report = buildAvailableReport(reading);
		const observedAt = new Date(Date.now()).toISOString();
		if (epoch !== cacheEpoch) return report;
		const key = cacheKey(fingerprint, endpoint);
		successCache.set(key, { at: Date.now(), report });
		failureCooldown.delete(key);
		await writeSnapshot({ fingerprint, endpoint, observedAt, report }).catch(() => undefined);
		return report;
	} catch (cause) {
		if (cause instanceof TokenLabError && (cause.status === 401 || cause.status === 403)) {
			return authFailureReport(cause.status, fingerprint, endpoint);
		}
		return rememberFailure(fingerprint, endpoint, cause, epoch);
	}
}

function startRefresh(apiKey: string, probeModel: string | undefined, fingerprint: string, endpoint: string): Promise<UsageReport> {
	const key = cacheKey(fingerprint, endpoint);
	const existing = inFlight.get(key);
	if (existing !== undefined) return existing;
	const task = refresh(apiKey, probeModel, fingerprint, endpoint, cacheEpoch).finally(() => {
		if (inFlight.get(key) === task) inFlight.delete(key);
	});
	inFlight.set(key, task);
	return task;
}

export async function fetchReport(input: unknown): Promise<UsageReport> {
	const parsed = usageAccountInputSchema.safeParse(input);
	if (!parsed.success) {
		return { status: "error", error: parsed.error.issues.map((issue) => issue.message).join("; ") };
	}
	const credential = await loadCredential();
	if (credential === null) return { status: "error", error: "AMD Token Lab key is not connected" };

	const fingerprint = hashAccountKey(credential.apiKey);
	const endpoint = tokenLabBaseUrl();
	const key = cacheKey(fingerprint, endpoint);
	const now = Date.now();

	const cachedSuccess = successCache.get(key);
	if (cachedSuccess !== undefined) {
		if (now - cachedSuccess.at < SUCCESS_TTL_MS) return cachedSuccess.report;
		successCache.delete(key);
	}

	const cachedFailure = failureCooldown.get(key);
	if (cachedFailure !== undefined) {
		if (now - cachedFailure.at < FAILURE_COOLDOWN_MS) return cachedFailure.report;
		failureCooldown.delete(key);
	}

	return startRefresh(credential.apiKey, credential.probeModel, fingerprint, endpoint);
}

export async function clearCachedUsage(): Promise<void> {
	cacheEpoch += 1;
	inFlight.clear();
	successCache.clear();
	failureCooldown.clear();
	await clearSnapshot();
}

export const amdTokenLabUsageSource: UsageSourceRegistration = {
	id: "amd-tokenlab-usage",
	label: ACCOUNT_LABEL,
	icon: "icon.svg",
	input: usageAccountInputSchema,
	discover: listAccounts,
	fetch: fetchReport,
};
