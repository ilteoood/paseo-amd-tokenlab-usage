# Ticket 04: Paseo publishing requirements and registry submission

Parent: [map](../map.md)
Type: `wayfinder:research` (AFK)
Status: open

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
