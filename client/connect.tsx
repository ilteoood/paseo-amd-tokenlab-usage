import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useRpc } from "@getpaseo/plugin/client";
import { ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import type { PluginScreenProps } from "@getpaseo/plugin/client";

import { disconnectConnectRpc, saveKeyRpc, statusConnectRpc } from "../shared/connect.ts";
import type { ConnectState } from "../shared/schema.ts";
import { messageOf } from "../shared/format.ts";
import { button, themedStyles, type StyleSheet } from "./styles.ts";

const IDLE_STATE: ConnectState = { status: "idle" };

export function ConnectScreen({ theme, layout }: PluginScreenProps) {
	const styles = themedStyles(theme);
	const status = useRpc(statusConnectRpc);
	const saveKey = useRpc(saveKeyRpc);
	const disconnect = useRpc(disconnectConnectRpc);
	const [state, setState] = useState<ConnectState>(IDLE_STATE);
	const [apiKey, setApiKey] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		void (async () => {
			try {
				const snapshot = await status({});
				if (!cancelled) setState(snapshot);
			} catch (cause) {
				if (!cancelled) setError(messageOf(cause));
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [status]);

	const onSave = async () => {
		const trimmed = apiKey.trim();
		if (trimmed.length === 0) {
			setError("Paste your AMD Token Lab API key.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			await saveKey({ apiKey: trimmed });
			setApiKey("");
			setState({ status: "connected" });
		} catch (cause) {
			setError(messageOf(cause));
		} finally {
			setBusy(false);
		}
	};

	const onDisconnect = async () => {
		setBusy(true);
		setError(null);
		try {
			await disconnect({});
			setState(IDLE_STATE);
		} catch (cause) {
			setError(messageOf(cause));
		} finally {
			setBusy(false);
		}
	};

	return (
		<ScrollView
			style={{ flex: 1, backgroundColor: styles.background }}
			contentContainerStyle={{
				padding: layout.compact ? 16 : 24,
				gap: layout.compact ? 12 : 18,
			}}
		>
			<Text style={{ color: styles.text, fontSize: layout.compact ? 18 : 22, fontWeight: "600" }}>
				AMD Token Lab Usage
			</Text>
			<Text style={{ color: styles.textMuted, fontSize: 13 }}>
				Connect an AMD Token Lab API key to show the key's points budget in the Paseo Usage modal. Each
				refresh sends a 1-token chat completion to read the budget headers.
			</Text>

			<Section title="Status" styles={styles}>
				{state.status === "connected" ? (
					<Text style={{ color: styles.text, fontSize: 14 }}>Connected</Text>
				) : (
					<Text style={{ color: styles.textMuted, fontSize: 14 }}>Not connected.</Text>
				)}
			</Section>

			<Section title="Action" styles={styles}>
				{state.status === "connected" ? (
					<Pressable
						accessibilityRole="button"
						accessibilityState={{ disabled: busy }}
						onPress={onDisconnect}
						disabled={busy}
						style={({ pressed }) => button(styles, { pressed, busy, variant: "danger" })}
					>
						{busy ? (
							<ActivityIndicator color={styles.text} />
						) : (
							<Text style={{ color: styles.danger, fontWeight: "600" }}>Disconnect</Text>
						)}
					</Pressable>
				) : (
					<>
						<TextInput
							accessibilityLabel="AMD Token Lab API key"
							autoCapitalize="none"
							autoCorrect={false}
							placeholder="tl-..."
							placeholderTextColor={styles.textMuted}
							secureTextEntry
							value={apiKey}
							onChangeText={setApiKey}
							style={{
								paddingVertical: 10,
								paddingHorizontal: 12,
								borderRadius: 8,
								borderWidth: 1,
								borderColor: styles.border,
								backgroundColor: styles.background,
								color: styles.text,
								fontSize: 14,
							}}
						/>
						<Pressable
							accessibilityRole="button"
							accessibilityState={{ disabled: busy }}
							onPress={onSave}
							disabled={busy}
							style={({ pressed }) => button(styles, { pressed, busy, variant: "primary" })}
						>
							{busy ? (
								<ActivityIndicator color={styles.text} />
							) : (
								<Text style={{ color: styles.accent, fontWeight: "600" }}>Save key</Text>
							)}
						</Pressable>
					</>
				)}
				{error ? (
					<Text accessibilityLiveRegion="polite" style={{ color: styles.danger, fontSize: 13 }}>
						{error}
					</Text>
				) : null}
			</Section>
		</ScrollView>
	);
}

function Section({ title, styles, children }: { title: string; styles: StyleSheet; children: ReactNode }) {
	return (
		<View
			style={{
				gap: 8,
				padding: 14,
				borderRadius: 10,
				borderWidth: 1,
				borderColor: styles.border,
				backgroundColor: styles.surface,
			}}
		>
			<Text style={{ color: styles.textMuted, fontSize: 12, fontWeight: "600" }}>{title}</Text>
			{children}
		</View>
	);
}
