# Ticket 05: Publish flow scope and deliverables

Parent: [map](../map.md)
Type: `wayfinder:grilling` (HITL)
Status: closed (2026-12-18)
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

## Resolution

Grilled 2026-12-18 (one round, 4/4 answered).

- **In scope, in order.** 1) Repo skeleton (`paseo-plugin.json`, `package.json`, `tsconfig.json`, `index.server.ts`, `index.client.tsx`, `.gitignore`, `LICENSE`, `assets/`); 2) implementation on a feature branch with tests, per ticket 06; 3) `README.md`, `OVERVIEW.md` and a real screenshot asset, per ticket 07; 4) commit and PR via `gh`; 5) push `main` (wayfinder docs) to the empty remote first; 6) registry submission to `paseo.sh/plugins` through the `getpaseo/plugins` issue form, source = public GitHub repository URL at `https://github.com/ilteoood/paseo-amd-tokenlab-usage`.
- **Out of scope:** no npm publish (host-library-only plugin, Git source is enough; publishing and its `files`/lock obligations are dropped); no git tag or GitHub release (registry submission accepts a Git ref or resolves `main`; Git updates are resubmitted manually later).
- **Install path in README.** Registry slug primary: `paseo plugin add ilteoood/paseo-amd-tokenlab-usage` once the listing is approved; Git direct `paseo plugin add git:ilteoood/paseo-amd-tokenlab-usage` documented as the available fallback until approval. Both are valid commands; README leads with the slug.
- **Screenshot.** Capture a real screenshot during ticket 07 from a local Paseo daemon with the plugin installed, using sample/connected state with no private key or account data; save under `assets/`, declare it in `paseo-plugin.json` `media` (and an `icon` PNG if a clean one can be produced), reference it in `OVERVIEW.md` and in the registry issue description. `OVERVIEW.md` must avoid the validator-forbidden install command strings and link to README for install steps.
- **Branch/PR.** Push existing `main` to origin, then create the implementation branch from `main` via `git-flow-branch-creator` and open the PR with `gh`.
- **Consequence for ticket 07:** README (install slug + Git fallback, connect/config, how it works, layout, tests, limitations), `OVERVIEW.md` (four-point listing structure, no forbidden install phrases), `assets/screenshot.png` + manifest `icon`/`media`, verification, self-review, commit, PR, registry issue form submission. No npm publish, no tag/release.
- **Map index:** `Decisions so far` — recorded as [Publish flow scope and deliverables](tickets/05-publish-flow-scope.md).
