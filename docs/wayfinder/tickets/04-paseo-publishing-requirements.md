# Ticket 04: Paseo publishing requirements and registry submission

Parent: [map](../map.md)
Type: `wayfinder:research` (AFK)
Status: closed

## Question

What does publishing a Paseo plugin require, and what does a Git install need?

Read `/Users/ilteoood/Documents/git/personal/paseo/public-docs/plugins/publishing.md`
(full file) and the registry/submission sections in the same checkout, plus
`public-docs/plugins/index.md` for the manifest and project layout. Record:

- Manifest requirements: `paseo-plugin.json` fields (`id`, `name`,
  `description`, `icon`, `media`, `translations`, `requirements.paseo`), where
  `OVERVIEW.md` lives, and the rules the publication validator enforces
  (including forbidden phrases such as `paseo plugin add` / `npm install` in
  an overview).
- Registry submission mechanics: how a plugin is submitted to the reviewed
  registry (`paseo.sh/plugins`) — PR, form, CLI command — and what listing
  ownership/`repository` requirements exist for npm vs Git installs.
- Direct Git install requirements: the `paseo plugin add git:owner/repo` form,
  what files must be committed, and whether `npm install`/build steps run on
  the daemon.
- Plugin package layout and dev tooling for this repo: `paseo-plugin.json`,
  `package.json` scripts/dependencies (host libs in `devDependencies`), lock
  requirements, `tsconfig`, test runner.

### Skills to load at session start

`research` (`/Users/ilteoood/.agents/skills/research/SKILL.md`), `wayfinder`.

## Closes when

`docs/wayfinder/research/paseo-publishing-requirements.md` exists with exact
steps, constraints and citations (file paths + line numbers or URLs).

## Resolution

Findings are in [paseo-publishing-requirements.md](../research/paseo-publishing-requirements.md).

- Manifest requires `id`; optional `name`, `description`, `icon`, `media`, `translations`, `requirements.paseo` (omitted means `<0.8.0`), `build`. `OVERVIEW.md` sits beside `paseo-plugin.json`; validator forbids literals `paseo plugin add`, `npm install`, `npm i` anywhere in an overview.
- Registry submission is the `getpaseo/plugins` GitHub issue form (no CLI command/PR), with public npm package or public GitHub URL; npm listing ownership requires a matching public GitHub `repository` in `package.json` or provenance. Approved install is `paseo plugin add owner/slug`.
- Direct Git install uses `paseo plugin add git:owner/repo` (plus `:plugin/path`, `--ref`); commit manifest, runtime entries, imported files and listing assets. Host-library-only plugins need no lock or build; with runtime npm deps commit `package-lock.json` and add `build: [["npm","ci","--omit=dev","--ignore-scripts"]]` (daemon needs npm on PATH).
- Reference plugin layout/tooling recorded: `package.json` with `typecheck: tsc --noEmit`, `test: bun test`, host libs in `devDependencies`, strict bundler-mode `tsconfig`, mocked-fetch Bun tests, `OVERVIEW.md` + `assets/`; it has no `files` field/runtime lock while current docs expect `files` to include package, entries, `client/server/shared`, overview and assets for npm.
