import type { UsageAccount, UsageBalance, UsageDetail, UsageReport, UsageScope, UsageSourceRegistration } from "@getpaseo/plugin/server/usage";
import { hashAccountKey, toneFromUsedPct, unavailable, usedPctOf, windowFromUsedPct } from "@getpaseo/plugin/server/usage";
import { messageOf } from "../shared/format.ts";
import { usageAccountInputSchema, type UsageAccountInput } from "../shared/schema.ts";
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
const ACCOUNT_INPUT: UsageAccountInput = { account: "amd-tokenlab" };

interface CachedReport {
	at: number;
	report: UsageReport;
}

const inFlight = new Map<string, Promise<UsageReport>>();
const successCache = new Map<string, CachedReport>();
const failureCooldown = new Map<string, CachedReport>();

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
			harness: ACCOUNT_LABEL,
			input: ACCOUNT_INPUT,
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

async function rememberFailure(fingerprint: string, endpoint: string, cause: unknown): Promise<UsageReport> {
	const stale = await freshSnapshot(fingerprint, endpoint);
	const report: UsageReport = stale === null ? { status: "error", error: messageOf(cause) } : attachObservedAt(stale.report, stale.observedAt);
	failureCooldown.set(fingerprint, { at: Date.now(), report });
	return report;
}

async function refresh(apiKey: string, fingerprint: string, endpoint: string): Promise<UsageReport> {
	try {
		const reading = await probeBudget(apiKey);
		if (reading === null) {
			return await rememberFailure(fingerprint, endpoint, new TokenLabError("AMD Token Lab returned no budget headers"));
		}
		const report = buildAvailableReport(reading);
		const observedAt = new Date(Date.now()).toISOString();
		successCache.set(fingerprint, { at: Date.now(), report });
		failureCooldown.delete(fingerprint);
		await writeSnapshot({ fingerprint, endpoint, observedAt, report }).catch(() => undefined);
		return report;
	} catch (cause) {
		if (cause instanceof TokenLabError && (cause.status === 401 || cause.status === 403)) {
			return authFailureReport(cause.status, fingerprint, endpoint);
		}
		return rememberFailure(fingerprint, endpoint, cause);
	}
}

function startRefresh(apiKey: string, fingerprint: string, endpoint: string): Promise<UsageReport> {
	const existing = inFlight.get(fingerprint);
	if (existing !== undefined) return existing;
	const task = refresh(apiKey, fingerprint, endpoint).finally(() => {
		inFlight.delete(fingerprint);
	});
	inFlight.set(fingerprint, task);
	return task;
}

export async function fetchReport(input: unknown): Promise<UsageReport> {
	const parsed = usageAccountInputSchema.safeParse(input);
	if (!parsed.success) {
		return { status: "error", error: parsed.error.issues.map((issue) => issue.message).join("; ") };
	}
	const credential = await loadCredential();
	if (credential === null) throw new Error("AMD Token Lab key is not connected");

	const fingerprint = hashAccountKey(credential.apiKey);
	const endpoint = tokenLabBaseUrl();
	const now = Date.now();

	const cachedSuccess = successCache.get(fingerprint);
	if (cachedSuccess !== undefined && now - cachedSuccess.at < SUCCESS_TTL_MS) return cachedSuccess.report;

	const cachedFailure = failureCooldown.get(fingerprint);
	if (cachedFailure !== undefined && now - cachedFailure.at < FAILURE_COOLDOWN_MS) return cachedFailure.report;

	return startRefresh(credential.apiKey, fingerprint, endpoint);
}

export async function clearCachedUsage(): Promise<void> {
	inFlight.clear();
	successCache.clear();
	failureCooldown.clear();
	await clearSnapshot();
}

export const amdTokenLabUsageSource: UsageSourceRegistration = {
	id: "amd-tokenlab-usage",
	label: ACCOUNT_LABEL,
	input: usageAccountInputSchema,
	discover: listAccounts,
	fetch: fetchReport,
};
