import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ConnectScreen } from "./client/connect.tsx";

export default function contribute(client: PluginClientContext): () => void {
	client.addScreen({
		id: "amd-tokenlab-connect",
		title: "AMD Token Lab Usage",
		Component: ConnectScreen,
	});
	client.addCommandCenterItem({
		id: "amd-tokenlab-setup",
		title: "Connect AMD Token Lab",
		icon: "Wallet",
		context: "global",
		onSelect(context) {
			context.openScreen({ screenId: "amd-tokenlab-connect" });
		},
	});
	return () => {};
}
