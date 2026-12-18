import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

const STORAGE_SUBDIR = "paseo-amd-tokenlab-usage";

export function resolveStorageDir(): string {
	const xdgData = process.env.XDG_DATA_HOME;
	if (xdgData && isAbsolute(xdgData)) return xdgData;
	return join(homedir(), ".local", "share");
}

export function storagePath(filename: string): string {
	return join(resolveStorageDir(), STORAGE_SUBDIR, filename);
}

export async function writeJsonAtomic<T>(path: string, value: T): Promise<void> {
	await mkdir(dirname(path), { recursive: true, mode: 0o700 });
	const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
	await writeFile(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
	await rename(tmp, path);
}

export async function readJsonFile(path: string): Promise<unknown | null> {
	let raw: string;
	try {
		raw = await readFile(path, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return null;
		throw error;
	}
	try {
		return JSON.parse(raw) as unknown;
	} catch {
		return null;
	}
}

export async function removeFile(path: string): Promise<void> {
	try {
		await unlink(path);
	} catch (error) {
		if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
	}
}
