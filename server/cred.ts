import { readFile, unlink } from "node:fs/promises";
import { storagePath, writeJsonAtomic } from "./storage.ts";

const CRED_FILENAME = "cred.json";

export interface Credential {
	apiKey: string;
	storedAt: number;
}

export function credPath(): string {
	return storagePath(CRED_FILENAME);
}

export async function loadCredential(): Promise<Credential | null> {
	let raw: string;
	try {
		raw = await readFile(credPath(), "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return null;
		throw error;
	}
	let parsed: Partial<Credential>;
	try {
		parsed = JSON.parse(raw) as Partial<Credential>;
	} catch {
		return null;
	}
	if (typeof parsed.apiKey !== "string" || parsed.apiKey.length === 0 || typeof parsed.storedAt !== "number") {
		return null;
	}
	return { apiKey: parsed.apiKey, storedAt: parsed.storedAt };
}

export async function saveCredential(credential: Credential): Promise<void> {
	await writeJsonAtomic(credPath(), credential);
}

export async function clearCredential(): Promise<void> {
	try {
		await unlink(credPath());
	} catch (error) {
		if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
	}
}
