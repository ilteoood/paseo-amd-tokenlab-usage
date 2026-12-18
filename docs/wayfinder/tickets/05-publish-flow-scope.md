# Ticket 05: Publish flow scope and deliverables

Parent: [map](../map.md)
Type: `wayfinder:grilling` (HITL)
Status: open
Blocked by: [Ticket 04](04-paseo-publishing-requirements.md)

## Question

What exactly does "plugin plus publish flow" include for this repo?

Candidate deliverables:

- Repo skeleton (`paseo-plugin.json`, `package.json`, `tsconfig`, `index.server.ts`,
  `index.client.tsx`, `README.md`, `OVERVIEW.md`, `LICENSE`, `.gitignore`).
- Feature branch + commit(s) + PR via `gh` (per `AGENTS.md`).
- README: install (`paseo plugin add git:https://github.com/ilteoood/paseo-amd-tokenlab-usage`
  vs registry slug), configuration/connect steps, how it works, layout, tests,
  limitations.
- `OVERVIEW.md` listing page and manifest `icon`/`media` assets (a screenshot of
  the usage card — real screenshot vs sample?).
- Registry submission to `paseo.sh/plugins` (PR/form per ticket 04), or only
  Git install for now.
- GitHub release / tag (and any versioning rule, e.g. `github-release` skill).
- Pushing `main` and handling the empty-remote initial commit.

Decide which items are in scope, in what order, and whether a real screenshot
of the Paseo Usage card is captured (and how, without exposing private data).

### Skills to load at session start

`grilling`, `domain-modeling`.

## Closes when

The included/excluded deliverables and their order are recorded with
rationale, written to this ticket's Resolution and indexed in the map's
Decisions so far.
