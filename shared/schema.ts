import { z } from "zod";

export const usageAccountInputSchema = z
	.object({
		account: z.literal("amd-tokenlab"),
	})
	.strict();
export type UsageAccountInput = z.infer<typeof usageAccountInputSchema>;

export const connectStatusSchema = z.enum(["idle", "connected"]);
export type ConnectStatus = z.infer<typeof connectStatusSchema>;

export const connectStateSchema = z
	.object({
		status: connectStatusSchema,
	})
	.strict();
export type ConnectState = z.infer<typeof connectStateSchema>;

export const saveKeyInputSchema = z
	.object({
		apiKey: z.string().trim().min(1),
	})
	.strict();
export type SaveKeyInput = z.infer<typeof saveKeyInputSchema>;

export const okOutputSchema = z
	.object({
		ok: z.literal(true),
	})
	.strict();
