# Map: AMD Token Lab usage-source plugin for Paseo

Label: `wayfinder:map`
Created: 2026-12-18

## Destination

A published Paseo usage-source plugin (`paseo-amd-tokenlab-usage`) in this repo,
modeled on `paseo-opencode-zen-usage`: paste an AMD Token Lab API key, probe the
OpenAI-compatible gateway with a 1-token chat completion, and show the key's
points budget (limit, used, remaining, reset/expiry, RPM when present) as one
usage window in Paseo's Usage modal. Includes README, PR and GitHub publishing
flow.

When this map closes, a user can install the plugin (the exact install path is settled in ticket 05), connect a Token Lab key, and see
their points budget card in Paseo.

## Notes

- Domain: AMD Token Lab (`https://api.tokenlab.amd.com/v1`), OpenAI-compatible
  gateway for AMD-hosted models. A Token Lab key has a points budget over a
  30-day access period. The API has no usage endpoint; budget is exposed only
  by response headers on a billed chat completion:
  `x-ratelimit-{limit,used,remaining}-user-budget-usd` and
  `x-ratelimit-reset-user-budget-usd` (epoch seconds), plus `*-user-rpm`.
  Measured probe cost ~1e-6 points.
- Dashboard (`https://notebooks.amd.com/tokenlab`, `/tokenlab/api/status` and
  `/usage`) is richer and free but requires an AMD SAML session cookie.
- Reference implementation on disk:
  `/Users/ilteoood/Documents/git/personal/paseo-opencode-zen-usage`
  (`server/usage.ts`, `server/cred.ts`, `client/connect.tsx`,
  `shared/schema.ts`, `test/*`).
- Paseo docs on disk: `/Users/ilteoood/Documents/git/personal/paseo/public-docs/plugins/reference.md`
  (usage sources at line 568) and `publishing.md`.
- Paseo usage-source contract essentials: `registerUsageSource({ id, label,
  icon?, provider?, input, discover, fetch })`; inputs name credential stores
  and never hold credentials; reports expose `planLabel`, `windows`,
  `balances`, `details`, `observedAt`; `unavailable()` for problems; 20 s
  fetch deadline; daemon caches reports 5 minutes (`forceRefresh` bypasses).
- Skills every session should consult: `paseo-plugin` (creation/contract),
  `ponytail` (implementation), `git-flow-branch-creator` / `git-commit`
  (branch and commit), reviews via `thermos` and `ponytail:ponytail-review`.
- Style per `AGENTS.md`: descriptive names, no explanatory inline comments.
  Verification: typecheck/lint/tests; PR via `gh`; never change git user
  config.
- Test pattern: mocked `globalThis.fetch`, `XDG_DATA_HOME` pointed at a
  tempdir.
- Tracker: local markdown (`docs/wayfinder/`).

## Decisions so far

- **What should this wayfinder effort produce?** — plugin plus publish flow:
  a working Paseo usage-source plugin in this repo, plus README, PR and GitHub
  publishing steps (charting round 1, user answer).
- **Which data source?** — Token Lab API key + billed 1-token probe reading
  `x-ratelimit-*` response headers (charting round 1, user answer).
- **What usage should the card surface?** — one points budget window: limit,
  used, remaining in points, plus expiry/reset and RPM if available (charting
  round 1, user answer).

### Closed tickets

- none yet

## Not yet specified

Fog toward the destination. Each item is specifiable on demand; nothing here
is sharp enough to be a ticket yet.

- Window naming and copy: the gateway reports a reset instant, not a named
  period; which label/short label to show.
- Behaviour when the probe returns 200 without budget headers, and how stale
  readings are presented after a failed refresh.
- Connect-screen visual states and error copy for a rejected key or missing
  quota.
- Stale-snapshot presentation on restore when the key changed or TTL expired.

## Out of scope

- Dashboard session-cookie source (`/tokenlab/api/status`, `/tokenlab/api/usage`) — ruled out by the user's data-source answer.
- Per-model breakdown, 30-day request counts, daily usage charts — only reachable through the dashboard source.
- Registering an agent provider for Token Lab models — this effort only adds a usage source.
- Refresh scheduling beyond Paseo's own usage-fetch cycle.
