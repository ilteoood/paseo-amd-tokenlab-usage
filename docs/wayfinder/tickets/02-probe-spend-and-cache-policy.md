# Ticket 02: Probe spend and caching policy

Parent: [map](../map.md)
Type: `wayfinder:grilling` (HITL)
Status: closed (2026-12-18)
Blocked by: [Ticket 01](01-tokenlab-probe-contract.md)

## Question

How should the plugin bound billed probe spend and cache readings?

Every `fetch()` normally triggers a billed probe (Paseo caches reports for 5
minutes but `forceRefresh` bypasses that). Decide:

- Whether the plugin adds its own memo/in-flight gate on top of Paseo's 5-minute
  cache, and its TTL.
- Cooldown for non-auth failures and for 200 responses missing budget headers
  (TokenTracker review found retries re-billing when only successes were
  memoized).
- Whether a last-good snapshot is persisted to disk (with key fingerprint +
  endpoint binding and TTL) or kept memory-only; TTL length; stale display
  after a failed refresh.
- Behaviour on 401/403: bypass cache to surface `unavailable({ kind: "rejected",
  status })`; expired key → `unavailable({ kind: "expired", expiresAt })` when
  the reset instant has passed.
- Behaviour after a credential change: never serve the previous key's snapshot.

### Skills to load at session start

`grilling`, `domain-modeling`.

## Closes when

Every bullet above has a recorded decision with its rationale, written to this
Every bullet above has a recorded decision with its rationale, written to this
ticket's Resolution and indexed in the map's Decisions so far.

## Resolution

Grilled 2026-12-18 (4/4 answered with the recommended option).

- **Probe gate.** The plugin adds its own in-flight dedupe and a 5-minute success memo on top of Paseo's cache, keyed by key fingerprint: `inFlight: Map<fingerprint, Promise<UsageReport>>` collapses concurrent fetches, and `successCache: Map<fingerprint, { at, report }>` serves a successful probe for 5 minutes even on `forceRefresh`. Rationale: every `fetch()` bills, and `forceRefresh` / multiple surfaces can bypass Paseo's cache; 5 minutes matches Paseo's own TTL so a forced refresh costs at most one probe per key per 5 min.
- **Failure cooldown.** Non-auth failures — 429, 5xx, and a `200` missing budget headers — are memoized for 60 s before the next probe, so retries cannot re-bill (the TokenTracker review bug was memoizing only successes). 401/403 are never cached and always bypass the memo; they are actionable and cost no probe credit.
- **Last-good snapshot.** A successful reading is persisted to `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/snapshot.json` (mode `0600`, atomic write) as `{ fingerprint, endpoint, observedAt, report }`, bound to the key fingerprint and endpoint URL. Within 12 h of `observedAt`, a failed refresh returns it as `available` with `observedAt` set so the UI can mark it stale; past 12 h the refresh error is reported. A snapshot for a different key or endpoint is never served.
- **Auth failure mapping.** 401/403 bypass every cache. If the key's known reset/expiry instant is in the past, return `unavailable({ kind: "expired", expiresAt })`; otherwise return `unavailable({ kind: "rejected", status })` with the upstream status.
- **Credential change.** On connect or disconnect the in-memory memo and the disk snapshot are cleared (and the snapshot is keyed by fingerprint), so the previous key's reading is never served to the new key.
- **Cleared fog:** the map's "Stale-snapshot presentation on restore when the key changed or TTL expired" item is settled here (snapshot is keyed and TTL-bounded; mismatched key is never shown).
- **Consequence for ticket 06:** the server module needs a memo/in-flight map, a failure-cooldown entry, a `0600` snapshot store, and `observedAt` on reports returned from the snapshot.
- **Map index:** `Decisions so far` — recorded as [Probe spend and caching policy](tickets/02-probe-spend-and-cache-policy.md).
