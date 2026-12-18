# paseo-amd-tokenlab-usage

AMD Token Lab points budget card in Paseo.

A [Paseo](https://paseo.sh) usage-source plugin (`>=0.17.0`) that connects with
an AMD Token Lab API key, probes the OpenAI-compatible gateway with a 1-token
chat completion, and reports the key's points budget in the Usage modal.

![AMD Token Lab card in the Paseo Usage modal](./assets/screenshot.png)

## Install

```sh
paseo plugin add ilteoood/paseo-amd-tokenlab-usage
```

Direct Git fallback:

```sh
paseo plugin add git:ilteoood/paseo-amd-tokenlab-usage
```

Requires Paseo 0.17+ on the daemon.

### Configuration

Open the `Connect AMD Token Lab` Command Center item, paste your key, and
press `Save key`. The key is validated against `GET /v1/models` before it is
saved, and the catalogue also chooses the probe model stored with the key. The
Usage modal then shows one card labelled `AMD Token Lab` with your
`Points budget` limit, used, remaining, reset time, and requests-per-minute
limit when the gateway returns one.

## How it works

1. **Connect** — `amd-tokenlab.connect.save` validates the pasted key with a
   free `GET /v1/models` request, chooses the probe model from that
   catalogue, and stores both in
   `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/cred.json` (falling back to
   `~/.local/share/...`; mode `0600`, written atomically). A 401 reports
   `Key rejected by AMD Token Lab`; a 403 reports
   `Access period ended`. The key is never saved when validation fails.
2. **Discover** — the daemon calls `discover`, which returns one `AMD Token
   Lab` account when a key is stored and the scope is global or a session
   model starts with `amd-tokenlab/`.
3. **Probe** — `fetch` sends one `POST /v1/chat/completions` with
   `max_tokens: 1` and `stream: false`. The model was chosen at connect from
   the visible catalogue, preferring the cheapest text models
   (`MiniCPM5-2B`, `MiniCPM-V-4.7-1B`, `Gemma-4-31B-IT`, `Qwen3.8-27B`) and
   excluding decision modalities (`Clef`, `d3`, `d3-flash`). Set
   `TOKENLAB_PROBE_MODEL` to override it; set `TOKENLAB_BASE_URL` to point the
   plugin at a different gateway.
4. **Read** — the budget exists only in response headers:
   `x-ratelimit-limit-user-budget-usd`,
   `x-ratelimit-used-user-budget-usd`,
   `x-ratelimit-remaining-user-budget-usd`,
   `x-ratelimit-reset-user-budget-usd` (epoch seconds), plus
   `x-ratelimit-limit-user-rpm` and `x-ratelimit-remaining-user-rpm`. The
   report exposes one summary window named `Points budget` (short label
   `pts`), a matching balance in `credits`, and an RPM detail when present.
5. **Cache** — a successful reading is memoised for five minutes per key
   fingerprint, concurrent fetches share one in-flight probe, and failures
   are held for a 60-second cooldown. A last-good snapshot in
   `$XDG_DATA_HOME/paseo-amd-tokenlab-usage/snapshot.json` is served with
   `observedAt` for up to twelve hours after a failed refresh. A 401 or 403
   is never cached and maps to `rejected` or `expired` using the snapshot's
   reset time. Saving or disconnecting a key clears the memo and snapshot.

The Token Lab API has no usage or balance endpoint; the probe costs roughly
1e-6 points and is the only way to read the budget.

## Layout

```text
paseo-plugin.json          id, display name, icon/media, requirement >=0.17.0
assets/                    listing icon and real Usage modal screenshot
index.server.ts            registers usage source + connect RPCs
index.client.tsx           registers connect screen + Command Center item
client/connect.tsx         key form and connection status
client/styles.ts           themed stylesheet over PluginTheme
server/usage.ts            UsageSourceRegistration, memo, cooldown, snapshot fallback
server/tokenlab.ts         catalogue, probe model choice, header parsing
server/connect.ts          save / disconnect orchestration
server/cred.ts             credential load / save / clear (XDG)
server/snapshot.ts         last-good report load / save / clear (XDG)
server/storage.ts          storage path and atomic 0600 JSON writes
shared/schema.ts           zod schemas for usage input and connect state
shared/connect.ts          connect RPC contracts
shared/format.ts           error message helper
test/                      bun test suite with mocked globalThis.fetch
```

## Tests

```sh
bun install
bun run typecheck
bun test
```

The suite mocks `globalThis.fetch`, points `XDG_DATA_HOME` at a tempdir, and
covers credential storage and permissions, header parsing and fallbacks,
catalogue and probe model choice, the probe request shape, error mapping,
five-minute memoisation, in-flight deduplication, failure cooldown, snapshot
expiry and key/endpoint mismatches, scope discovery, and the connect RPC
wiring.

## What's missing on purpose

- No dashboard session-cookie source (`notebooks.amd.com/tokenlab/api/status`
  or `/usage`). The plugin reads only the API key and gateway response
  headers.
- No agent provider registration for Token Lab models; this effort adds only
  a usage source.
- No background job or refresh scheduler — reports refresh on Paseo's usage
  fetch cycle and the five-minute memo.
- No per-model breakdown, daily charts, or 30-day request counts; those are
  dashboard-only data.

## License

MIT — Copyright (c) 2026 Matteo Pietro Dazzi.
