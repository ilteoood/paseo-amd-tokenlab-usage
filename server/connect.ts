import type { ConnectState } from "../shared/schema.ts";
import { messageOf } from "../shared/format.ts";
import { clearCredential, loadCredential, saveCredential } from "./cred.ts";
import { TokenLabError, chooseProbeModel, fetchCatalog } from "./tokenlab.ts";
import { clearCachedUsage } from "./usage.ts";

export async function readConnectState(): Promise<ConnectState> {
	const credential = await loadCredential();
	return { status: credential === null ? "idle" : "connected" };
}

function connectErrorMessage(cause: unknown): string {
	if (cause instanceof TokenLabError) {
		if (cause.status === 401) return "Key rejected by AMD Token Lab";
		if (cause.status === 403) return "Access period ended";
		return cause.message;
	}
	return messageOf(cause);
}

export async function saveApiKey(apiKey: string): Promise<void> {
	let probeModel: string;
	try {
		probeModel = chooseProbeModel(await fetchCatalog(apiKey));
	} catch (cause) {
		throw new Error(connectErrorMessage(cause));
	}
	await saveCredential({ apiKey, storedAt: Date.now(), probeModel });
	await clearCachedUsage();
}

export async function disconnectApiKey(): Promise<void> {
	await clearCredential();
	await clearCachedUsage();
}
