# Ticket 07: README, verification, PR and publish deliverables

Parent: [map](../map.md)
Type: `wayfinder:task` (AFK)
Status: closed
Blocked by: [Ticket 05](05-publish-flow-scope.md),
[Ticket 06](06-implement-tokenlab-usage-source.md)

## Question

Close out the effort on the feature branch:

1. `README.md`: install, configuration/connect, how it works, layout, tests,
   what is missing on purpose. `OVERVIEW.md` and manifest assets as decided in
   ticket 05.
2. Verification: typecheck, lint (if configured), tests; `git diff` review.
3. Self-review via subagents using the `thermos` and `ponytail:ponytail-review`
   skills; fix valid findings.
4. Commit with `git-commit` rules; open the PR via `gh` with summary, changes,
   why, test plan (fill any template).
5. Publish deliverables decided in ticket 05 (push, release, registry
   submission).

### Skills to load at session start

`ponytail`, `git-commit`, `thermos`, `ponytail:ponytail-review`.

## Closes when

README/PR/publish deliverables exist as scoped, verification is green, and
the Resolution records commands run, results, and PR URL.

## Resolution

Completed on 2026-12-18.

- Documentation and listing assets: `README.md`, `OVERVIEW.md`, `assets/icon.png`, `assets/screenshot.png` (real Paseo Usage modal captured from the local daemon with sample data), and manifest `icon`/`media` entries.
- Verification: `bun run typecheck` clean; `bun test` passed 62 tests (152 expects). `git diff --check` clean.
- Self-review: `thermos` and `ponytail-review` findings addressed (probe-model persistence, bounded connect/refresh probes, snapshot reset/expiry handling, cache keys, in-flight race, remaining clamp, storage fallback, UI primitives/accessibility, docs accuracy); no open blockers.
- Commits on `feature/tokenlab-usage-source`: `4c9da93` (feat), `8c13071` (wayfinder), `1ee2f2c` (fix), `bbc903c` (docs), merged into `main` at `6f7aa0c`.
- PR: https://github.com/ilteoood/paseo-amd-tokenlab-usage/pull/1 (merged; GitGuardian checks passed).
- Registry submission: https://github.com/getpaseo/plugins/issues/6362 (source `https://github.com/ilteoood/paseo-amd-tokenlab-usage`, category Extras).
- Runtime verification: installed plugin in local Paseo daemon, connected the test key, confirmed Usage modal card and plugin MCP tools; fixture daemon stopped to avoid host-port collision.
