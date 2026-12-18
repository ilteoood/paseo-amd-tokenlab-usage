# Token Lab probe contract (Ticket 01)

Researched 2026-12-18 against public primary sources only (no local user API keys were used).

- Official Token Lab page: https://notebooks.amd.com/tokenlab (fetched 2026-12-18)
- AMD Developer Community post (2026-11-13): https://devcommunity.amd.com/t/cant-beat-free-gemma-4-31b-on-amd-token-lab-with-a-local-chat-page-and-an-adk-agent/1385
- TokenTracker PR #1280 (`xiufengsun/TokenTracker`, `docs/tokenlab-limits.md`, `src/lib/tokenlab-limits.js`, `test/tokenlab-limits.test.js`): https://github.com/xiufengsun/TokenTracker/pull/1280 (inspected 2026-12-18)
- `weiplwei/dsh-amd-quota` (`lib/index.js`, `README.md`): https://github.com/weiplwei/dsh-amd-quota (inspected 2026-12-18)
- `aqiu817/magpie-amd-cloud` (`README.en.md`, `lib/catalog.mjs`, `lib/points.mjs`, `lib/usage.mjs`): https://github.com/aqiu817/magpie-amd-cloud (inspected 2026-12-18)
- `matrived/hermes-amd-tokenlab-provider` (`__init__.py`, `README.md`): https://github.com/matrived/hermes-amd-tokenlab-provider (inspected 2026-12-18)
- Live unauthenticated probes against `https://api.tokenlab.amd.com/v1` on 2026-12-18 (see "Live observations")

## Summary

Token Lab is an OpenAI-compatible gateway at `https://api.tokenlab.amd.com/v1` (chat completions + Anthropic-style `/v1/messages`). The dollar allowance ("points") is only observable in the `x-ratelimit-*-user-budget-usd` header family of a **successful** `POST /v1/chat/completions` response. There is no free usage/balance endpoint. A probe therefore costs one minimal billed completion, and its response headers are the only reliable balance source.

## 1. Base URL and API surface

- Base URL: `https://api.tokenlab.amd.com/v1` (official page, Connect section; verified live with `GET /v1/models`).
- Supported endpoints, from the live 404 error body of an unknown path (2026-12-18):
  `/v1/chat/completions`, `/v1/messages`, `/v1/messages/count_tokens`, `/v1/models`, `/v1/ocr`, `/v1/audio/speech`, `/v1/systemone`.
- No `/v1/responses` (official page, Codex CLI note: "Token Lab serves `/v1/chat/completions`, not `/v1/responses`").
- Auth header: `Authorization: Bearer tl-...`; keys start with `tl-` and are minted at https://notebooks.amd.com/tokenlab (official page; magpie README:48).

## 2. Model catalogue (`GET /v1/models`)

- Requires a valid bearer token. Live unauthenticated `GET /v1/models` returns `401` with body:
  `{"error":{"message":"Invalid Token Lab API key.","type":"invalid_request_error","code":"invalid_api_key"}}` (observed 2026-12-18).
- Response shape used by clients: `{ "data": [ { "id": "...", "architecture": { "output_modalities": ["text"], ... }, ... } ] }` (TokenTracker `src/lib/tokenlab-limits.js` `readTokenlabCatalog`; TokenTracker test fixture `{ id: "MiniCPM5-2B", architecture: { output_modalities: ["text"] } }`).
- Pricing/points rates are **not** exposed by `/v1/models`; prices come from dashboard/docs model cards. `aqiu817/magpie-amd-cloud` `lib/catalog.mjs`: "TokenLab ... 目录无 pricing 字段, cost 全部来自静态表"; README.en.md: "The catalog carries no pricing field — all prices below come from the console cards."
- Decision/classifier entries to exclude: entries whose `architecture.output_modalities` includes `"decision"` — `Clef`, `d3`, `d3-flash` (TokenTracker `readTokenlabCatalog` filters `output_modalities.includes("decision")`; `matrived/hermes-amd-tokenlab-provider/__init__.py` `_NON_CHAT_MODELS = {"clef","d3","d3-flash"}`, "Routing endpoints listed by /v1/models that are not chat models"; magpie README: decision models use `/v1/systemone`, not chat).
- Other non-chat entries in the catalog: `OmniVoice` (audio), `MinerU2.5-Pro` (ocr) — magpie README.en.md:66. Filter to entries whose output modalities include `text` and that are not `decision`.
- Official page (2026-12-18): "Added 2 new models: `DeepSeek-V4.1-Flash`, `Qwen4-35B-A3B`" on 16 Dec 2026.

### Known chat models and prices (console cards, pts/M in / out)

From `aqiu817/magpie-amd-cloud` `README.en.md` (international table, reconciled 2026-11-13, and `lib/catalog.mjs` `LAB_FALLBACK_MODELS`); cross-checked with `matrived/hermes-amd-tokenlab-provider` curated list (adds `Qwen4-35B-A3B`) and official 2026-12-16 update note:

| Model | Context | Input / Output / Cache-read (pts per M tokens) |
|---|---|---|
| DeepSeek-V4-Flash | 1,048,576 | 0.14 / 0.28 / 0.0028 |
| DeepSeek-V4.1-Flash | 1,048,576 | 0.28 / 0.56 / 0.0056 |
| Gemma-4-31B-IT | 262,144 | 0.035 / 0.07 / 0.0007 |
| Qwen3.8-27B | 262,144 | 0.035 / 0.07 / 0.0007 |
| MiniCPM-V-4.7-1B | 262,144 | 0.035 / 0.07 / 0.0007 |
| MiniCPM-V-4.7-35B-A3B | 262,144 | 0.035 / 0.07 / 0.0007 |
| MiniCPM5-2B | 131,072 | 0.035 / 0.07 / 0.0007 |
| Qwen4-35B-A3B | (not in magpie table) | listed by official 2026-12-16 update; hermes curated list |

- `GET /v1/models` is the live source of truth for what a given key can see (all sources agree); names change, so do not hardcode a single model without a fallback.
- Cheapest tier: `0.035 / 0.07` pts/M, which includes `MiniCPM5-2B`, `MiniCPM-V-4.7-1B`, `Gemma-4-31B-IT`, `Qwen3.8-27B`.

## 3. Rate-limit / budget headers

Exact header family (lowercase on the wire; case-insensitive lookup), observed on a **200** `POST /v1/chat/completions` response only:

| Header | Meaning |
|---|---|
| `x-ratelimit-limit-user-budget-usd` | Total budget allowance for the key's access period |
| `x-ratelimit-remaining-user-budget-usd` | Remaining allowance |
| `x-ratelimit-used-user-budget-usd` | Used allowance |
| `x-ratelimit-reset-user-budget-usd` | Reset/expiry instant, **Unix epoch seconds** |
| `x-ratelimit-limit-user-rpm` | Requests-per-minute limit |
| `x-ratelimit-remaining-user-rpm` | Requests remaining this minute |

Sample values (TokenTracker `src/lib/tokenlab-limits.js` header comment and `test/tokenlab-limits.test.js` fixture):

```
x-ratelimit-limit-user-budget-usd:     5.000000
x-ratelimit-remaining-user-budget-usd: 4.991557
x-ratelimit-used-user-budget-usd:      0.008443
x-ratelimit-reset-user-budget-usd:     1799659891
x-ratelimit-limit-user-rpm:            30
x-ratelimit-remaining-user-rpm:        29
```

(1799659891 = 2027-01-11T09:31:31Z, i.e. a ~30-day expiry.)

Second sample from `weiplwei/dsh-amd-quota/README.md`:

```
x-ratelimit-limit-user-budget-usd: 5.000000
x-ratelimit-used-user-budget-usd: 0.122051
x-ratelimit-remaining-user-budget-usd: 4.877949
x-ratelimit-reset-user-budget-usd: 1798586941
x-ratelimit-limit-user-rpm: 20
x-ratelimit-remaining-user-rpm: 15
```

(1798586941 = 2026-12-29T23:29:01Z.)

### Units: points vs USD

- The header suffix is `-user-budget-usd`, and the values are decimal **USD** (`5.000000` for a 5-point budget).
- "Points" and the header's "USD" are the same numeric scale: `1 pt ≡ 1 nominal USD`. `aqiu817/magpie-amd-cloud/lib/usage.mjs` (comparing AMD console pts vs API `*_usd` fields): "1 pt ≡ 1 名义美元"; README.en.md: "Quota is displayed in the console's pts unit (same values as the API's `*_usd` fields, 1 pt ≡ 1 nominal USD, not real charges)."
- Official page FAQ: "Points measure how much you've used. Each model uses points per million tokens at its own rate... Your key has a points budget for its 30-day access period. Points don't reset daily." "Points show relative usage per model, not a charge."
- New accounts currently show **5 points** on the official page ("Points remaining 5", "New accounts start with 5 points"). Older community reports mention 10 points/30 days (2026-11-13 devcommunity post; magpie README reconciled 2026-11-13). Treat `limit` from the header as authoritative, never assume 5 or 10.
- A 5-point budget therefore reports `x-ratelimit-limit-user-budget-usd: 5.000000`. Crediting the key is per-key: the header family is scoped to the presented `tl-` key; regenerating a key keeps points/access period, while each key has its own budget headers.
- One standard non-standard field also exists on responses: `usage.cost` (pts consumed by that call; verified to match catalog math) — `magpie-amd-cloud/lib/points.mjs` header comment and README.en.md:21. Not needed if headers are read.

### Reset semantics

- The reset instant is the key's **30-day access-period expiry**, not a monthly/daily quota reset. Official page: "Access period 30 days starting when you get your key"; FAQ: "Requests return HTTP 429 when your points are used up, and HTTP 403 when your access period has ended"; "Your key has a points budget for its 30-day access period. Points don't reset daily." Extend once by 15 days, requestable in the last 5 days (official FAQ).
- `x-ratelimit-reset-user-budget-usd` is epoch **seconds** (both TokenTracker and dsh parse `* 1000`; dsh README calls it expiry and notes the clock starts at key creation and does not pause).
- TokenTracker notes the reset instant is server-chosen and "currently ~monthly", with no `limit_window_seconds` header. Prefer treating it as the server-supplied reset/expiry instant rather than computing `created_at + 30d` locally.
- `used`/`remaining` are derived when only one is present; a response without a positive `limit` should be treated as an error, not `0%` (TokenTracker `parseTokenlabRateLimitHeaders`).

## 4. Minimal billed probe request

Shape used by both verified clients:

```
POST https://api.tokenlab.amd.com/v1/chat/completions
Authorization: Bearer <tl-key>
Content-Type: application/json

{
  "model": "<cheapest visible chat model>",
  "messages": [{ "role": "user", "content": "hi" }],
  "max_tokens": 1,
  "stream": false
}
```

(TokenTracker `probeTokenlabBudget` in `src/lib/tokenlab-limits.js`: model from catalog, `messages: [{role:"user", content:"hi"}]`, `max_tokens: 1`, `stream: false`. dsh-amd-quota `probeIntlUsage` uses the same shape with content `"1"` and default model `Gemma-4-31B-IT`.)

- The probe body is irrelevant; only the **response headers** carry budget data. Cancel/consume the body promptly.
- Observed/claimed cost: TokenTracker docs say order of **$0.00001 per probe**; dsh README says about **1e-6 points** per probe. With the cheapest tier at 0.035 pts/M input and 0.07 pts/M output, a 1-token-in / 1-token-out probe plus any reasoning overhead lands between ~1e-7 and ~1e-5 pts. Budget one tiny fraction of a point per probe and gate probes (TokenTracker uses a 5-minute per key/endpoint/model in-memory gate + 12h last-good disk cache).
- Cheapest safe probe target: first available from preferred cheap list `MiniCPM5-2B`, `MiniCPM-V-4.7-1B`, `Gemma-4-31B-IT`, `Qwen3.8-27B` (TokenTracker `TOKENLAB_PREFERRED_PROBE_MODELS`), else first chat (non-decision) model in `GET /v1/models`.
- `Gemma-4-31B-IT` is the practical default used by dsh-amd-quota and hermes (`default_aux_model`), but catalog-driven selection is safer because the catalog changes (2026-12-16 added two models).

### Recommended probe-model selection rule

1. If `TOKENLAB_PROBE_MODEL` (or an equivalent explicit override env var) is set and non-empty, use it verbatim.
2. Else fetch `GET /v1/models` (free).
3. Keep entries where `architecture.output_modalities` is absent or does not include `"decision"`, and prefer entries whose modalities include `"text"`; drop known non-chat ids `Clef`, `d3`, `d3-flash` (and audio/ocr-only entries if modality metadata identifies them).
4. If the filtered catalog is non-empty: pick the first present id from the cheap preference list `["MiniCPM5-2B", "MiniCPM-V-4.7-1B", "Gemma-4-31B-IT", "Qwen3.8-27B"]`; otherwise the first chat entry.
5. If the catalog fetch fails, fall back to the first preference id (`MiniCPM5-2B`) or `Gemma-4-31B-IT` as a known-good default (sources differ on ordering; both are cheapest tier).

### Environment override convention

- TokenTracker uses `TOKENLAB_PROBE_MODEL` (plus `TOKENLAB_API_KEY`, `TOKENLAB_BASE_URL`) — `src/lib/tokenlab-limits.js`.
- dsh-amd-quota uses `DSH_AMD_QUOTA_PROBE_MODEL` (default `Gemma-4-31B-IT`) — `lib/index.js`.
- Both conventions exist; for this project, supporting `TOKENLAB_PROBE_MODEL` matches the most complete client. Also recognizing `AMD_TOKENLAB_*` matches hermes/magpie-style naming, but only one env var is necessary.

## 5. Error behaviour

- **401 invalid/expired/rotated key**: live unauthenticated/invalid-key probe on both `GET /v1/models` and `POST /v1/chat/completions` (2026-12-18):
  HTTP `401`, body `{"error":{"message":"Invalid Token Lab API key.","type":"invalid_request_error","code":"invalid_api_key"}}`. magpie README:128: 401 on `amd-cloud-lab` means the 30-day access period elapsed or the key was regenerated. TokenTracker treats `401`/`403` as `auth_error` and bypasses caches.
- **403 access period ended**: official FAQ: "Requests return HTTP 403 when your access period has ended." magpie README:129 also says lab 402/403 may mean points exhausted/access missing; official FAQ says points exhausted is 429. TokenTracker treats both 401 and 403 as auth errors (actionable).
- **429 points exhausted or rate limit**: official FAQ: "Requests return HTTP 429 when your points are used up"; "Up to the limit shown above, in requests per minute, per key. Over the limit you get HTTP 429 with a Retry-After header." magpie README:116: 429 carries `Retry-After` and mentions `model_concurrency_rate_limit_exceeded` (shared-model concurrency) plus `token_*`/`ip_*` codes. Retry-After is present; budget headers are not (see below).
- **5xx**: official page FAQ: 502/503/504 are usually short-lived; retry after a few seconds; response may include `Retry-After`; OpenAI/Anthropic SDKs retry 5xx automatically (`max_retries`, default 2) but not a stream that already started. No evidence 5xx carries budget headers; treat as unknown/no-budget-headers.
- **Error responses carry no budget headers**: TokenTracker docs/lib: `/v1/models`, `/v1/messages`, `/v1/messages/count_tokens`, `400`/`404` bodies, `OPTIONS` and error responses carry no `x-ratelimit-*-user-budget-usd` headers (verified against a live key). dsh README: "失败请求（401/404/429）的响应里没有额度头" (failed requests 401/404/429 carry no quota headers). Official page does not document budget headers on errors.
- **Unknown endpoint**: live `GET /v1/usage` (even with an invalid key) returns `404` with a body listing supported endpoints (observed 2026-12-18). Unknown model names are rejected with `400` before reaching the backend (magpie README:118).
- Because errors lack budget headers, a probe must surface an error/auth state rather than fabricate a zero balance.

## 6. Free usage/balance endpoint

- **None shipped as of 2026-12-18.** Official documented surface (and live 404 body) has no usage/balance/quota/credits endpoint.
- TokenTracker PR #1280 (2026-12-14 research, `docs/tokenlab-limits.md`): `/v1/usage`, `/v1/me`, `/v1/quota`, `/v1/key` all return 404 with the supported-endpoint list.
- dsh-amd-quota README: `/v1/usage`, `/v1/credits`, `/v1/balance`, `/v1/quota`, `/v1/me`, `/v1/key` are all 404; the server only implements inference paths. Note this differs from the **China** Radeon Cloud/Token Factory service (`developer.amd.com.cn`), which has a free `GET /v1/usage`; do not confuse the two.
- Live confirmation 2026-12-18: unauthenticated `GET /v1/usage`, `/v1/credits`, `/v1/balance`, `/v1/quota`, `/v1/me`, `/v1/key` all return `404` with `{"error":{"message":"Unknown Token Lab endpoint. Supported: /v1/chat/completions, /v1/messages, /v1/messages/count_tokens, /v1/models, /v1/ocr, /v1/audio/speech, /v1/systemone. ...","code":"not_found"}}`.
- Balance history and renewal exist only on the web profile page at https://notebooks.amd.com/profile (magpie README:20, 60).

## 7. Live observations log (2026-12-18)

| Probe | Result |
|---|---|
| `GET https://api.tokenlab.amd.com/v1/models` (no auth) | `401`, `invalid_api_key` body |
| `POST /v1/chat/completions` with `Bearer tl-invalid` | `401`, `invalid_api_key` body |
| `GET /v1/usage`, `/v1/credits`, `/v1/balance`, `/v1/quota`, `/v1/me`, `/v1/key` | `404`, `Unknown Token Lab endpoint` body listing supported endpoints |

No live key was used; the authenticated `/v1/models` catalogue, header values and probe cost above come from the cited public client implementations and the official page.

## 8. Implementation implications for this plugin

1. Treat the budget as **USD-scale points** (`limit/used/remaining` parsed as decimal USD; display as pts or USD consistently; `reset` header as epoch seconds -> ISO).
2. Probe only via a 200 `POST /v1/chat/completions`, with `max_tokens: 1`, `stream: false`, a tiny prompt, and a model chosen by the selection rule above.
3. Cache/gate probes (5-minute in-memory refresh, last-good disk cache TTL, keyed by key fingerprint); errors (401/403/429/5xx) carry no headers and must not overwrite a good reading or display 0.
4. Do not call any usage/balance endpoint; none exists.
5. Support `TOKENLAB_PROBE_MODEL` override; keep base URL overridable (`https://api.tokenlab.amd.com/v1`).
