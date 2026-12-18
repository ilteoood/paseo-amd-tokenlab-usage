import { readJsonFile, removeFile, storagePath, writeJsonAtomic } from "./storage.ts";

const CRED_FILENAME = "cred.json";

export interface Credential {
	apiKey: string;
	storedAt: number;
	probeModel?: string;
}

export function credPath(): string {
	return storagePath(CRED_FILENAME);
}

export async function loadCredential(): Promise<Credential | null> {
	const parsed = await readJsonFile(credPath());
	if (typeof parsed !== "object" || parsed === null) return null;
	const candidate = parsed as Partial<Credential>;
	if (typeof candidate.apiKey !== "string" || candidate.apiKey.length === 0 || typeof candidate.storedAt !== "number") {
		return null;
	}
	if (candidate.probeModel !== undefined && (typeof candidate.probeModel !== "string" || candidate.probeModel.length === 0)) {
		return null;
	}
	const credential: Credential = {
		apiKey: candidate.apiKey,
		storedAt: candidate.storedAt,
	};
	if (candidate.probeModel !== undefined) credential.probeModel = candidate.probeModel;
	return credential;
}

export async function saveCredential(credential: Credential): Promise<void> {
	await writeJsonAtomic(credPath(), credential);
}

export async function clearCredential(): Promise<void> {
	await removeFile(credPath());
}
