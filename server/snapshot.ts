import { readFile, unlink } from "node:fs/promises";
import type { UsageReport } from "@getpaseo/plugin/server/usage";
import { storagePath, writeJsonAtomic } from "./storage.ts";

const SNAPSHOT_FILENAME = "snapshot.json";

export type AvailableUsageReport = Extract<UsageReport, { status: "available" }>;

export interface StoredSnapshot {
	fingerprint: string;
	endpoint: string;
	observedAt: string;
	report: AvailableUsageReport;
}

export function snapshotPath(): string {
	return storagePath(SNAPSHOT_FILENAME);
}

export async function readSnapshot(): Promise<StoredSnapshot | null> {
	let raw: string;
	try {
		raw = await readFile(snapshotPath(), "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return null;
		throw error;
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!isStoredSnapshot(parsed)) return null;
	return parsed;
}

function isStoredSnapshot(value: unknown): value is StoredSnapshot {
	if (typeof value !== "object" || value === null) return false;
	const candidate = value as Partial<StoredSnapshot>;
	if (typeof candidate.fingerprint !== "string") return false;
	if (typeof candidate.endpoint !== "string") return false;
	if (typeof candidate.observedAt !== "string") return false;
	if (!Number.isFinite(Date.parse(candidate.observedAt))) return false;
	const report = candidate.report as Partial<AvailableUsageReport> | undefined;
	if (typeof report !== "object" || report === null) return false;
	if (report.status !== "available") return false;
	return Array.isArray(report.windows);
}

export async function writeSnapshot(snapshot: StoredSnapshot): Promise<void> {
	await writeJsonAtomic(snapshotPath(), snapshot);
}

export async function clearSnapshot(): Promise<void> {
	try {
		await unlink(snapshotPath());
	} catch (error) {
		if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
	}
}
