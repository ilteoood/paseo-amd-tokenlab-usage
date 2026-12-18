# Ticket 06: Implement the Token Lab usage-source plugin

Parent: [map](../map.md)
Type: `wayfinder:task` (AFK)
Status: open
Blocked by: [Ticket 01](01-tokenlab-probe-contract.md),
[Ticket 02](02-probe-spend-and-cache-policy.md),
[Ticket 03](03-connect-flow-and-credential-storage.md)

## Question

Implement the plugin end to end on a feature branch, following the resolutions
of tickets 01–03 and the reference plugin layout.

### Scope

1. Scaffold the project: `paseo-plugin.json`, `package.json`, `tsconfig.json`,
   `index.server.ts`, `index.client.tsx`, `.gitignore`, `LICENSE`.
2. Server: credential storage module (load/save/clear, atomic, `0600`);
   Token Lab probe (cheapest model from `/v1/models` unless resolved otherwise,
   `max_tokens: 1`, `stream: false`); header parsing; caching/cooldown per
   ticket 02; `registerUsageSource` with `discover`/`fetch`; connect/status/
   disconnect RPCs per ticket 03.
3. Shared: zod schemas for credential input and RPC contracts; formatting
   helper.
4. Client: connect screen with paste-key form and status, registered as a
   Command Center item (mirroring `paseo-opencode-zen-usage/client/connect.tsx`
   and its styles).
5. Tests per the existing pattern (mocked `globalThis.fetch`, tempdir
   `XDG_DATA_HOME`): header parsing (case-insensitivity, missing headers,
   derived used/remaining), probe request shape, cache/cooldown behaviour,
   credential round trip and permissions, discover/fetch reports, error
   mapping (401/403, missing quota, expired).

### Out of scope

- README, listing page, PR, release, registry submission (tickets 05/07).

### Skills to load at session start

`paseo-plugin`, `ponytail`, `git-flow-branch-creator`.

## Closes when

`bun run typecheck` clean and `bun test` green with the new tests, diff in
lane. Record the branch, commit and test counts in the Resolution.
