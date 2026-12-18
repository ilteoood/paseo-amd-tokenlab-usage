# Ticket 03: Connect flow and credential storage

Parent: [map](../map.md)
Type: `wayfinder:grilling` (HITL)
Status: open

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
