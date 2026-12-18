# Ticket 07: README, verification, PR and publish deliverables

Parent: [map](../map.md)
Type: `wayfinder:task` (AFK)
Status: open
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
