import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { clearCredential, credPath, loadCredential, saveCredential } from "../server/cred.ts";
import { resolveStorageDir } from "../server/storage.ts";
import { createStorageFixture } from "./helpers.ts";

const storage = createStorageFixture();

beforeEach(() => storage.setup());
afterEach(() => storage.teardown());

describe("credential store", () => {
	test("saves and loads the credential under the plugin storage directory", async () => {
		const credential = { apiKey: "tl-secret", storedAt: 1767225600000 };
		await saveCredential(credential);
		expect(credPath()).toBe(`${storage.dir}/paseo-amd-tokenlab-usage/cred.json`);
		expect(await loadCredential()).toEqual(credential);
	});

	test("ignores a relative XDG_DATA_HOME", () => {
		process.env.XDG_DATA_HOME = "relative/data";
		expect(resolveStorageDir()).toBe(join(homedir(), ".local", "share"));
	});

	test("writes the credential file with owner-only permissions", async () => {
		await saveCredential({ apiKey: "tl-secret", storedAt: 1 });
		const info = await stat(credPath());
		expect(info.mode & 0o777).toBe(0o600);
	});

	test("returns null when no credential is stored", async () => {
		expect(await loadCredential()).toBeNull();
	});

	test("returns null when the credential file is corrupt", async () => {
		await saveCredential({ apiKey: "tl-secret", storedAt: 1 });
		await Bun.write(credPath(), "{not json");
		expect(await loadCredential()).toBeNull();
	});

	test("returns null when the stored credential misses required fields", async () => {
		await Bun.write(credPath(), JSON.stringify({ apiKey: "", storedAt: 1 }));
		expect(await loadCredential()).toBeNull();
	});

	test("clears the credential and tolerates repeated clears", async () => {
		await saveCredential({ apiKey: "tl-secret", storedAt: 1 });
		await clearCredential();
		expect(await loadCredential()).toBeNull();
		await clearCredential();
	});
});
