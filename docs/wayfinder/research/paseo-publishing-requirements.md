# Paseo publishing requirements and registry submission

Research ticket: [04-paseo-publishing-requirements.md](../tickets/04-paseo-publishing-requirements.md)

Primary sources:

- Paseo docs checkout: `/Users/ilteoood/Documents/git/personal/paseo/public-docs/plugins/`
  (`publishing.md`, `index.md`, `reference.md`, `migration.md`).
- Reference plugin checkout:
  `/Users/ilteoood/Documents/git/personal/paseo-opencode-zen-usage/`.

## 1. Manifest (`paseo-plugin.json`)

Required root manifest beside `package.json` and `tsconfig.json`
(`public-docs/plugins/reference.md:54-74`). Fields
(`public-docs/plugins/reference.md:80-99`):

| Field | Required | Behavior |
| --- | --- | --- |
| `id` | Yes | Default installation ID (`reference.md:82`). Lowercase letter start, lowercase letters/numbers/hyphens (`reference.md:145`). |
| `name` | No | Non-empty display name for registry, website, Settings row, settings header; falls back to ID (`reference.md:83`). |
| `icon` | No | Package-relative PNG (`reference.md:84`). |
| `media` | No | Array of package-relative image/video paths or HTTPS URLs; empty array valid (`reference.md:85`). |
| `description` | No | Non-empty summary under the plugin name in Settings (`reference.md:86`). |
| `translations` | No | Listing text keyed by canonical language tag other than `en`: each value sets only `name` and/or `description` as non-empty strings; read by the registry at publication, ignored by Paseo itself (`reference.md:87`, `publishing.md:54-71`). |
| `requirements` | No | Object with only `paseo`, an npm semver range (`reference.md:104-107`). Omitted means `<0.8.0` and is rejected by Paseo 0.8+ (`reference.md:105-106`). Unknown keys rejected (`reference.md:97-98`). Prereleases satisfy a range their stable core satisfies (`reference.md:115`). Daemon re-checks version before install, preparation, load, startup, enable, and reload (`reference.md:123`). |
| `build` | No | List of non-empty argv arrays run without a shell from staged plugin dir after resolving exact commit/manifest; install and update run `build` before validation, compilation, activation, or replacement (`reference.md:3402-3419`). |

Paths are relative to `paseo-plugin.json`, use forward slashes, and cannot contain
`..` segments (`reference.md:91-92`, `publishing.md:103`). Unknown top-level
fields are ignored (`reference.md:97`). `name`, `icon`, and `media` require
Paseo `>=0.11.0` (`reference.md:99-100`, `publishing.md:104`). The scaffold
writes `requirements.paseo` as `>=` the current CLI version and pins the matching
SDK (`reference.md:119-121`); raise it when adopting newer APIs.

`OVERVIEW.md` lives beside `paseo-plugin.json` and must be included in the
published package; optional for submission because a reviewer can write the
listing from the README (`publishing.md:25-28`).

Runtime entries (`reference.md:133-157`):

- `index.client.tsx` (app, per client) when any UI/callback/theme/attachment source.
- `index.server.ts` (daemon subprocess) when any handler/hooks/settings persistence/provider.
- At least one entry required; both accept `.ts`/`.tsx`; only an old `index.ts` fails to load (`reference.md:140-142`).
- Other code must live under `client/`, `server/`, or `shared/`; a module at the plugin root is a compile error (`reference.md:148-157`).

## 2. Listing rules (`OVERVIEW.md`) and publication validator

Required order/content (`publishing.md:30-44`):

1. What the plugin does.
2. How it works when not obvious.
3. Setup: settings, accounts, tokens, external tools, supported OS and Paseo versions.
4. Useful capabilities, settings, data access, permissions, limitations.

Must describe where data goes, including prompts/tool results sent to agent
providers; local storage does not mean data stays on the host. Runtime software
downloads must explain what is installed, its source, and require explicit user
confirmation before download, including activation/connection tests; declining
must leave software uninstalled (`publishing.md:37-40`).

Use plain factual language and sentence case; omit marketing, unsupported
claims, badges, changelogs, contributing/license sections, and irrelevant
implementation details (`publishing.md:42-44`).

Validator-forbidden phrases anywhere in an overview, including development or
setup examples: `paseo plugin add`, `npm install`, `npm i`. Link to the README
for those commands (`publishing.md:46-47`).

A one-sentence description comes from `package.json`'s `description` for npm or
the manifest `description` for Git (`publishing.md:49-50`).

Overview translations (`publishing.md:73-81`):

- Publish a complete copy named `OVERVIEW.<tag>.md` next to `OVERVIEW.md`
  (e.g. `OVERVIEW.zh-CN.md`). Scaffold `files` includes `OVERVIEW.*.md`.
- Registry accepts a canonical language tag with a 2- or 3-letter code other
  than `en`; ignores `OVERVIEW.backup.md` and non-canonical `OVERVIEW.zh-cn.md`;
  treats a 3-letter name like `OVERVIEW.old.md` as a language.
- Overview rules apply to translations too.

Icons/screenshots (`publishing.md:83-117`):

- Visual plugins (themes, panels, other visual interfaces) need at least one
  current-interface image with sample data and hidden private details; an icon
  alone does not satisfy it. Plugins without their own visual interface do not
  need screenshots (`publishing.md:85-87`).
- Declare local images in `paseo-plugin.json` (`icon`, `media`) before
  publishing; `icon` is package-relative PNG; `media` images are PNG/JPG/JPEG/
  WebP/GIF, videos MP4/WebM, first image is card thumbnail (`publishing.md:89-110`).
- Create referenced files and include `assets/` in `package.json` `files` for
  npm (`publishing.md:102`).
- Public media URLs need supported extension (case-insensitive), HTTP 200, and
  matching image/video content type; SVG and extensionless URLs rejected (`publishing.md:112-114`).
- Media URLs can instead be supplied in the submission/review PR (`publishing.md:116-117`).

## 3. Registry submission mechanics

Registry URL: `paseo.sh/plugins` (browse) backed by default registry
`https://plugins.paseo.sh` (`reference.md:3299-3301`; install list confirms
browse URL `public-docs/plugins/index.md:15-19`).

Submission is a GitHub issue form, not a CLI command or direct PR:

- Open `https://github.com/getpaseo/plugins/issues/new?template=submit-plugin.yml`
  so the issue receives the submission label that starts intake (`publishing.md:226-227`).
- Title = plugin name (`publishing.md:229`).
- **Source** = public npm package name/page or GitHub repository/folder URL;
  include version or Git ref for a specific release (npm defaults to `latest`).
  Registry IDs and local directories are not submission sources (`publishing.md:230-232`).
- Select categories; include interface-image URLs in the issue description (`publishing.md:233`).
- Bot opens a review PR. Reviewer inspects artifact/dependencies without running
  plugin code, completes listing, and records exact approved version or commit.
  Publication requires the review policy (`getpaseo/plugins/REVIEW.md`), including
  locked installation inputs and appropriate data access, even if automated
  validation passes (`publishing.md:235-238`).
- Requested changes: reply on review PR with corrected version/revision or image
  URL; reviewer updates pin/listing. Intake errors retry automatically; missing
  images/overview do not block opening the PR (`publishing.md:240-242`).

Ownership and source constraints:

- npm listings require a GitHub repository for listing ownership supplied via
  `package.json` `repository` or npm provenance. `repository` must point at the
  public source repository so pinning determines the listing owner; provenance
  is optional but if present its repository must match. A matching source
  checkout is not required for artifact review (`publishing.md:132-135`).
- Registry submission accepts public GitHub sources and public npm packages
  (`publishing.md:221-222`).
- Approved listings install with `paseo plugin add owner/slug` (`publishing.md:244-248`).
- npm releases receive automatic update PRs; Git updates are submitted manually
  with the desired revision (`publishing.md:250-252`).
- Approved registry installations stay on approved pins; direct npm/Git installs
  follow their own update rules (`publishing.md:251-252`).

## 4. Publish on npm

Steps (`publishing.md:119-190`):

1. Use an npm scope you can publish to; authenticate with `npm login`. Set
   `name`, `version`, remove `private`, set `repository.type=git` and
   `repository.url=git+https://github.com/<owner>/<repo>.git`
   (`publishing.md:121-130`).
2. Keep Paseo host libraries and type-only deps in `devDependencies`; runtime
   libs in `dependencies`. Registry submission needs a lock with exact versions,
   resolved sources, integrity for every installed dependency tree, including
   transitive (`publishing.md:137-141`).
3. With runtime deps: `npm install --package-lock-only --ignore-scripts` then
   `npm shrinkwrap`. npm publishes `npm-shrinkwrap.json`, not
   `package-lock.json`; a repository-only lock or exact direct version does not
   lock users' installed tree (`publishing.md:143-153`).
4. Host-library/dev-only plugins need no runtime lock unless a preparation
   command installs dependencies; bundling a lib and removing the runtime
   dependency is an alternative (`publishing.md:155-158`).
5. Generate files first, then `npm run typecheck` and
   `npm pack --dry-run --ignore-scripts`; dry run skips packing scripts
   (`publishing.md:160-167`). Check file list contains `paseo-plugin.json`, at
   least one runtime entry, every imported local module, declared overview and
   assets, and shrinkwrap when required. Repository-only import aliases and files
   outside the package do not reach users; scaffold includes entries and
   `client/`, `server/`, `shared/`; add other asset dirs to `files`
   (`publishing.md:169-172`).
6. Confirm declared preparation command succeeds on supported Node/npm; an
   out-of-sync/incompatible lockfile blocks install (`publishing.md:174-175`).
7. `npm publish --access public` (`publishing.md:177-179`).
8. On a test daemon install exact published version with
   `paseo plugin install npm:@acme/paseo-review@1.0.0`, then `paseo plugin ls`;
   require `running` with no error before submission (`publishing.md:181-190`).

npm acquisition details (`reference.md:3328-3346`): daemon host needs Node.js
with npm on `PATH`; daemon uses host npm config/credentials; client does not run
npm; daemon installs candidate and production deps in an isolated directory and
keeps complete dependency tree plus `package-lock.json` when activating. Failed
download/install/manifest check/preparation/compile/activation discards candidate
(`reference.md:3344-3346`).

Private npm packages can use GitHub Packages: follow npm steps with org scope,
publish with `--registry=https://npm.pkg.github.com`; configure `.npmrc`
`@scope:registry=...` and login on daemon host as Paseo user (`publishing.md:276-309`).

## 5. Direct Git installation and shared Git repository

- Direct install commands: `paseo plugin add git:acme/paseo-review` and
  subdirectory form `paseo plugin add git:acme/monorepo:plugins/review`
  (`publishing.md:212-217`). `--ref` selects branch/tag/commit for initial
  installation only (`publishing.md:219-220`).
- Accepted source forms include `git:owner/repository` or `github:owner/repository`,
  `git:<URL or SCP>`, npm, host dir; append `:relative/plugin/path` for
  subdirectories (`reference.md:3262-3280`). `paseo plugin add` and
  `paseo plugin install` are aliases (`reference.md:3257`).
- Direct installation supports private repos and other Git hosts when daemon has
  access; registry accepts public GitHub/npm only (`publishing.md:219-222`).
- For public registry via Git, push to a public GitHub repository and include
  manifest, runtime entries, imported files, and listing assets. Git tags and
  commits are optional at submission; provide one to select revision or reviewer
  resolves `main` (`publishing.md:194-196`).
- If preparation installs runtime npm deps, commit a synchronized
  `package-lock.json` and add manifest `build`:
  `{"build": [["npm", "ci", "--omit=dev", "--ignore-scripts"]]}` (`publishing.md:198-205`).
  `npm ci` consumes the committed lock and fails on disagreement; `--omit=dev`
  excludes dev tools; `--ignore-scripts` suppresses dependency lifecycle scripts;
  daemon needs npm on `PATH`. Host-library-only plugins need no preparation
  command (`publishing.md:207-210`).
- Paseo compiles TypeScript, so ordinary plugins need no separate publication
  build; keep generated modules in runtime directories and host-provided modules
  external (`publishing.md:256-257`).
- Paseo suppresses npm lifecycle scripts during acquisition; manifest `build`
  commands still run, including scripts they invoke; keep inputs locked and
  inspectable and remove Git-only dependency-install commands from npm manifests
  (`publishing.md:259-262`).
- Any other setup dependency tree needs its own complete lock: npm runtime
  manifest+locks with `npm ci`; Python exact versions + SHA-256 hashes for all
  transitive packages installed with
  `python -m pip install --require-hashes -r requirements-documents.txt`
  (`publishing.md:264-274`).
- Update semantics: Git update checks remote default HEAD regardless of initial
  `--ref`; npm checks `latest` and offers only newer; `--check`/`--yes`;
  explicit `--version`/`--ref` selects one plugin; remove deletes managed files
  for Git/npm, never directory source (`reference.md:3371-3398`).

## 6. Concrete reference plugin layout and dev tooling

Path: `/Users/ilteoood/Documents/git/personal/paseo-opencode-zen-usage/`.

Layout (directories and files; `README.md:103-122`):

- `paseo-plugin.json` at root, with `id`, `name`, `description`,
  `requirements.paseo` = `>=0.11.0` (`paseo-plugin.json:1-6`).
- `package.json`, `tsconfig.json` at root (`README.md` layout).
- `index.client.tsx`, `index.server.ts`.
- `client/` (`connect.tsx`, `workspaces.tsx`, `styles.ts`), `server/` (`auth.ts`,
  `cred.ts`, `orgs.ts`, `plumbing.ts`, `selection.ts`, `storage.ts`, `types.ts`,
  `usage.ts`), `shared/` (`connect.ts`, `format.ts`, `schema.ts`).
- `test/` (`auth.test.ts`, `plumbing.test.ts`, `selection.test.ts`,
  `usage.test.ts`), `assets/command_center.png`, `OVERVIEW.md`, `README.md`,
  `LICENSE`, `bun.lock`.
- Notes: reference plugin has no `package-lock.json`/`npm-shrinkwrap.json`
  (only `bun.lock`) and no `files` field in `package.json`. Under current docs,
  scaffold convention expects `files` to include `paseo-plugin.json`, runtime
  entries, `client/`, `server/`, `shared/`, `OVERVIEW.md`/`OVERVIEW.*.md`, and
  `assets/` for npm (`publishing.md:27`, `73-74`, `102`, `169-172`).

`package.json` (`package.json:1-19`):

- `name`: `paseo-opencode-zen-usage`, `version`: `0.1.0`, `description`,
  `type`: `module`, `license`: `MIT`.
- `scripts`: `typecheck: tsc --noEmit`, `test: bun test`.
- `devDependencies`: `@getpaseo/plugin ^0.11.2`, `@types/bun latest`,
  `@types/react ~19.3.0`, `react 19.3.1`, `react-native 0.87.1`,
  `typescript ^5.6.0`.
- No `dependencies`, no runtime lock, no `build` command.

`tsconfig.json` (`tsconfig.json:1-20`):

- `lib: ["ESNext"]`, `target: ESNext`, `jsx: react-jsx`, `module: Preserve`,
  `moduleDetection: force`, `moduleResolution: bundler`,
  `allowImportingTsExtensions: true`, `verbatimModuleSyntax: true`,
  `noEmit: true`, `strict: true`, `skipLibCheck: true`,
  `noFallthroughCasesInSwitch: true`, `noUncheckedIndexedAccess: true`,
  `noImplicitOverride: true`, `types: ["bun", "react"]`.
- `include`: `index.client.tsx`, `index.server.ts`, `client`, `server`,
  `shared`, `test`.
- No DOM lib, so browser globals belong only in `client/web.ts` (`index.md`
  documents this; reference plugin has no web file).

Tests (`README.md:124-135`; `test/auth.test.ts:1-45`):

- Bun test runner (`bun test`), imports `afterEach`, `beforeEach`, `describe`,
  `expect`, `test` from `bun:test`.
- Mocks `globalThis.fetch`, points `XDG_DATA_HOME` at a temp dir, restores
  global fetch and deletes env var in `afterEach`.
- README test flow: `bun install`, `bun run typecheck`, `bun test`.

`OVERVIEW.md` (`OVERVIEW.md:1-64`) follows the four-point listing structure
("What this plugin is", "How it works", "Setup", then data/limits sections),
contains no forbidden install commands, and states Paseo 0.11+ requirement.
`README.md:10-14` carries the direct Git install command
(`paseo plugin add git:https://github.com/ilteoood/paseo-opencode-zen-usage`).

## 7. Practical implications for this repo

- Minimum manifest: `id`, `name`, `description`, `requirements.paseo`
  (`>=0.11.0` if using usage-source APIs), optionally `icon`/`media`; add
  `assets/` and an explicit `files` array for npm.
- If the plugin only uses host-provided libraries (`@getpaseo/plugin`,
  React/React Native, Zod) kept in `devDependencies`, no runtime lock or
  `build` step is required for either Git or npm installation; the daemon
  compiles TypeScript itself.
- If npm publishing is chosen, add `repository` pointing at the public GitHub
  repo before submission; registry ownership is derived from it.
- Direct Git install works through the comma-free `git:owner/repo` shorthand
  (forward slashes, no `https://` needed; README uses full URL form which is
  also accepted), with public repo files committed; no npm on daemon needed when
  there are no runtime deps.
- Submit to registry only via the `getpaseo/plugins` issue form with public
  npm package or public GitHub URL; expected install after approval is
  `paseo plugin add owner/slug`.
