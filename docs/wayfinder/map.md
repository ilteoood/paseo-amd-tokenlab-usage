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

- [Token Lab probe contract — models, pricing, headers, errors](tickets/01-tokenlab-probe-contract.md) (research, 2026-12-18): budget only appears on a 200 chat completion as `x-ratelimit-{limit,remaining,used}-user-budget-usd`, epoch-seconds `x-ratelimit-reset-user-budget-usd` (30-day key expiry) and `x-ratelimit-*-user-rpm`; 1 pt ≡ 1 nominal USD; decision models (`Clef`, `d3`, `d3-flash`) excluded via `output_modalities: ["decision"]`; cheapest tier 0.035/0.07 pts/M (`MiniCPM5-2B`, `MiniCPM-V-4.7-1B`, `Gemma-4-31B-IT`, `Qwen3.8-27B`); probe is `max_tokens: 1`, `stream: false` with `TOKENLAB_PROBE_MODEL` override; 401/403/429/5xx carry no budget headers; no free usage/balance endpoint exists. Findings: [research/tokenlab-probe-contract.md](research/tokenlab-probe-contract.md).
- [Paseo publishing requirements and registry submission](tickets/04-paseo-publishing-requirements.md) (research, 2026-12-18): manifest needs `id` and `requirements.paseo` (omitted means `<0.8.0`); `OVERVIEW.md` sits beside `paseo-plugin.json` and its validator forbids `paseo plugin add`, `npm install`, `npm i`; registry submission is the `getpaseo/plugins` GitHub issue form (no CLI/PR), approved install `paseo plugin add owner/slug`; direct Git install `paseo plugin add git:owner/repo`; host-library-only plugins need no lock or build, runtime npm deps need lock + `build: [["npm","ci","--omit=dev","--ignore-scripts"]]`; reference plugin uses `typecheck: tsc --noEmit`, `test: bun test`, host libs in `devDependencies`, strict bundler `tsconfig`, `OVERVIEW.md` + `assets/` but lacks a `files` field/runtime lock. Findings: [research/paseo-publishing-requirements.md](research/paseo-publishing-requirements.md).
- [Probe spend and caching policy](tickets/02-probe-spend-and-cache-policy.md) (grilling, 2026-12-18): in-flight dedupe + 5-min success memo per key fingerprint; 60 s cooldown for 429/5xx/200-missing-headers, 401/403 never cached; last-good snapshot persisted `0600` to `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/snapshot.json` keyed by fingerprint+endpoint, served as `available` with `observedAt` for 12 h after a failed refresh; 401/403 bypass cache → `expired` when reset passed else `rejected{status}`; key change clears memo and snapshot.
- [Connect flow and credential storage](tickets/03-connect-flow-and-credential-storage.md) (grilling, 2026-12-18): one active key pasted into a Command Center screen and stored in `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/cred.json` (`0600`, atomic, `{apiKey, storedAt, probeModel?}`; no env var, Pi auth store not read); account `key = "amd-tokenlab-usage"`, label `AMD Token Lab`; cache fingerprint uses `hashAccountKey(apiKey)`; `discover` returns it globally and for sessions with `model.startsWith("amd-tokenlab/")`; Save validates via free `GET /v1/models` (200 saves; 401/403/429/5xx surfaced, not saved); RPCs `amd-tokenlab.connect.{status,save,disconnect}`.
- [Publish flow scope and deliverables](tickets/05-publish-flow-scope.md) (grilling, 2026-12-18): deliverables in order are skeleton, implementation on a feature branch, README + OVERVIEW + real screenshot, commit/PR via `gh`, push `main` to the empty remote first, registry submission via the `getpaseo/plugins` issue form using the public GitHub URL; out of scope: npm publish, git tag, GitHub release; README leads with registry slug `paseo plugin add ilteoood/paseo-amd-tokenlab-usage` (Git direct fallback `git:ilteoood/paseo-amd-tokenlab-usage`); screenshot captured from a local Paseo daemon with sample/connected state and no private data, saved under `assets/` and declared in manifest `icon`/`media`; `OVERVIEW.md` avoids forbidden install command strings.

- [Implement the Token Lab usage-source plugin](tickets/06-implement-tokenlab-usage-source.md) (task, 2026-12-18): plugin implemented end to end on branch `feature/tokenlab-usage-source` (commit `4c9da93`); window named `Points budget` (short `pts`), balance in `credits`, RPM detail `N of M remaining`; typecheck clean, 57 tests pass across 4 files.
- [README, verification, PR and publish deliverables](tickets/07-publish-and-verify.md) (task, 2026-12-18): docs/assets and manifest media added; typecheck clean, 62 tests pass; reviews addressed; PR https://github.com/ilteoood/paseo-amd-tokenlab-usage/pull/1 merged (`6f7aa0c`); registry submission https://github.com/getpaseo/plugins/issues/6362.

## Not yet specified

Fog toward the destination. Each item is specifiable on demand; nothing here
is sharp enough to be a ticket yet.

## Out of scope

- Dashboard session-cookie source (`/tokenlab/api/status`, `/tokenlab/api/usage`) — ruled out by the user's data-source answer.
- Per-model breakdown, 30-day request counts, daily usage charts — only reachable through the dashboard source.
- Registering an agent provider for Token Lab models — this effort only adds a usage source.
- Refresh scheduling beyond Paseo's own usage-fetch cycle.
