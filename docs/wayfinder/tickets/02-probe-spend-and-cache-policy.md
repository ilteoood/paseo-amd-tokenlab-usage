# Ticket 02: Probe spend and caching policy

Parent: [map](../map.md)
Type: `wayfinder:grilling` (HITL)
Status: open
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
ticket's Resolution and indexed in the map's Decisions so far.
