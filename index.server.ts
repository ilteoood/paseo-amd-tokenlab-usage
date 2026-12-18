import type { PluginServerContext } from "@getpaseo/plugin/server";
import { disconnectApiKey, readConnectState, saveApiKey } from "./server/connect.ts";
import { amdTokenLabUsageSource } from "./server/usage.ts";
import { disconnectConnectRpc, saveKeyRpc, statusConnectRpc } from "./shared/connect.ts";

export default function contribute(server: PluginServerContext): () => void {
	server.registerUsageSource(amdTokenLabUsageSource);
	server.handle(statusConnectRpc, async () => readConnectState());
	server.handle(saveKeyRpc, async ({ apiKey }) => {
		await saveApiKey(apiKey);
		return { ok: true as const };
	});
	server.handle(disconnectConnectRpc, async () => {
		await disconnectApiKey();
		return { ok: true as const };
	});
	return () => {};
}
