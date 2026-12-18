import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { connectStateSchema, okOutputSchema, saveKeyInputSchema } from "./schema.ts";

export const statusConnectRpc = defineRpc({
	name: "amd-tokenlab.connect.status",
	input: z.object({}).strict(),
	output: connectStateSchema,
});

export const saveKeyRpc = defineRpc({
	name: "amd-tokenlab.connect.save",
	input: saveKeyInputSchema,
	output: okOutputSchema,
});

export const disconnectConnectRpc = defineRpc({
	name: "amd-tokenlab.connect.disconnect",
	input: z.object({}).strict(),
	output: okOutputSchema,
});

export const connectRpcs = [statusConnectRpc, saveKeyRpc, disconnectConnectRpc] as const;
