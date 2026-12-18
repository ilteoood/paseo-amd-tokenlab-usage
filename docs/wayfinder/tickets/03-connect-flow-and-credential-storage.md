# Ticket 03: Connect flow and credential storage

Parent: [map](../map.md)
Type: `wayfinder:grilling` (HITL)
Status: closed (2026-12-18)

## Question

How does the user add or remove a Token Lab key in Paseo, and how is it stored?

The reference plugin (`paseo-opencode-zen-usage`) uses a Command Center item
`Connect OpenCode Zen` with a client screen (`client/connect.tsx`) backed by
daemon RPCs, and stores credentials in
`$XDG_DATA_HOME/paseo-opencode-zen-usage/cred.json` (mode `0600`). Paseo's
usage-source contract says inputs name credential stores and never hold
credentials.

Decide:

- Connect UI shape: paste-key form + Save + Disconnect on a Command Center
  item screen (mirroring the Zen plugin), and the exact labels/copy.
- RPC set and names (`status`, `connect`, `disconnect` or equivalent).
- Credential file location and schema (`cred.json` under
  `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/`, mode `0600`, atomic write).
- Account identity: one `UsageAccount` per stored key; `key` derivation via
  `hashAccountKey` over what value (never put the raw key in inputs or
  reports); label shown (e.g. "AMD Token Lab" plus key hint?).
- Single key vs multiple keys, and whether `discover` returns `[]` when no key
  is stored.
- How connect validates the key (a live probe? saving without probing?) and
  how failures surface in the connect screen.
- Whether `sessionMatches`/session scoping applies (Token Lab is not an agent
  provider, so likely global-only).

### Skills to load at session start

`grilling`, `domain-modeling`.

## Closes when

Every bullet above has a recorded decision with its rationale, written to this
ticket's Resolution and indexed in the map's Decisions so far.

## Resolution

Grilled 2026-12-18 (two rounds, 8/8 answered).

- **Single active key.** The plugin manages one Token Lab key at a time. Saving a new key replaces the old one and clears memo and snapshot; `discover` returns one account when a key is stored and `[]` otherwise. Rationale: Paseo's usage card is per account; multi-key management adds list UI and per-key cache/snapshot keying nobody asked for.
- **Credential store.** Paste-key form owns `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/cred.json`, mode `0600`, atomic write (tmp + rename), schema `{ "apiKey": string, "storedAt": number }`. No env var: like the Zen reference plugin, the plugin owns its store; the daemon never passes env to usage sources. The Pi `~/.pi/agent/auth.json` entry for `amd-tokenlab` and `AMD_TOKENLAB_API_KEY`/`~/.pi/free.json` are **not** read — a user who only uses Token Lab through Pi can still paste the same key here, and the plugin stays self-contained.
- **Account identity.** `key = hashAccountKey(apiKey)` (sha256 hex, valid account key); `label = "AMD Token Lab"`; `harness = "AMD Token Lab"`. The raw key never appears in `input`, reports or labels. Input is `{ "account": "amd-tokenlab" }` or equivalent, carrying no secret.
- **Discovery scoping.** `discover` returns the account when `scope.kind === "global"` and when `scope.kind === "session"` with `scope.model?.startsWith("amd-tokenlab/")` (Pi running the `amd-tokenlab` provider: `usageSession().model` is `amd-tokenlab/<ModelId>`); `[]` for other sessions. The registration leaves `provider` unset so account discovery is not gated on a Paseo provider registry entry; per-account `provider` is left unset too. Rationale: user confirmed Token Lab is an agent provider in `pi-free`, and the session scope match lets the usage card surface in the agent popover for Token Lab sessions.
- **Connect validation.** On Save, probe `GET /v1/models` (free, no points) with the pasted key before writing `cred.json`. Save button shows busy while probing; only `200` saves. `401` → "Key rejected by AMD Token Lab"; `403` → "Access period ended"; `429`/`5xx`/network → show upstream status/message and keep the key unsaved. Rationale: a free auth check avoids spending budget on connect and still catches bad keys; the first billed chat probe occurs at first usage fetch.
- **Connect UI and RPCs.** Command Center item `Connect AMD Token Lab` (icon `"Wallet"`, context `"global"`) opens screen `amd-tokenlab-connect` titled `AMD Token Lab Usage`. Screen sections: intro copy, Status (`Connected` / `Not connected.`), Action (key text field + `Save key` primary button when disconnected; `Disconnect` danger button when connected), plus inline error text. RPCs: `amd-tokenlab.connect.status` → `{ status: "connected" | "idle" }` (no key material); `amd-tokenlab.connect.save` (input `{ apiKey }`) → `{ ok: true }` or throws; `amd-tokenlab.connect.disconnect` → `{ ok: true }`. Mirrors the Zen plugin's `defineRpc` pattern.
- **Cleared fog:** the map's "Connect-screen visual states and error copy for a rejected key or missing quota" item is settled here (states/copy above; missing quota on fetch is ticket 02's mapping).
- **Consequence for ticket 06:** server modules `cred.ts` (`loadCredential`, `saveCredential`, `clearCredential`, `credPath`), `storage.ts` (`storagePath`, `writeJsonAtomic` mode 0600), `connect.ts` RPC contracts, and `client/connect.tsx` implementing the paste form; `discover` session match on `amd-tokenlab/`; `input` schema without secrets.
- **Map index:** `Decisions so far` — recorded as [Connect flow and credential storage](tickets/03-connect-flow-and-credential-storage.md).
