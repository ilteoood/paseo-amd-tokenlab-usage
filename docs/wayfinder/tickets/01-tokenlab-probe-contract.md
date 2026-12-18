# Ticket 01: Token Lab probe contract — models, pricing, headers, errors

Parent: [map](../map.md)
Type: `wayfinder:research` (AFK)
Status: closed

## Question

What are the current facts an implementation needs to send a minimal billed
probe against `https://api.tokenlab.amd.com/v1` and parse the budget reliably?

- `GET /v1/models` response shape and model catalogue: available model ids,
  which entries are decision/classifier models (`output_modalities: ["decision"]`)
  to exclude, whether pricing/points rates are exposed there or only in the
  dashboard/docs, and which model is the cheapest safe probe target.
- Exact header family on `POST /v1/chat/completions` success:
  `x-ratelimit-{limit,remaining,used}-user-budget-usd`,
  `x-ratelimit-reset-user-budget-usd` (epoch seconds) and `x-ratelimit-*-user-rpm`.
  Units: the dashboard calls the allowance "points" while headers say
  `-user-budget-usd`; confirm whether a 5-point budget reports `5.000000` and
  how a `tl-` key maps to a budget. Confirm whether the reset instant is the
  30-day key access expiry.
- Minimal probe request shape: `max_tokens: 1`, `stream: false`, cheapest model,
  prompt content; observed/claimed cost (~1e-6 points).
- Error behaviour: HTTP status for invalid key (401/403), rate limit (429,
  headers?), 5xx; whether error responses carry budget headers.
- Whether Token Lab has shipped a free usage/balance endpoint since the
  TokenTracker PR research (2026-12-14: `/v1/usage`, `/v1/credits`,
  `/v1/balance`, `/v1/quota` all absent).
- Whether an env override convention (e.g. `TOKENLAB_PROBE_MODEL`) matters.

### Skills to load at session start

`research` (`/Users/ilteoood/.agents/skills/research/SKILL.md`), `wayfinder`.

## Closes when

`docs/wayfinder/research/tokenlab-probe-contract.md` exists with findings,
primary-source citations and a recommended probe-model selection rule. Quote
exact header names and any sample values observed.

## Resolution

Findings are in [tokenlab-probe-contract.md](../research/tokenlab-probe-contract.md) (2026-12-18; public sources + unauthenticated live probes only).

- Budget appears only in `x-ratelimit-{limit,remaining,used}-user-budget-usd` and `x-ratelimit-reset-user-budget-usd` (epoch seconds) on a 200 `POST /v1/chat/completions`, plus `x-ratelimit-{limit,remaining}-user-rpm`. Values are decimal USD where 1 point ≡ 1 nominal USD (5-point budget → `5.000000`). Reset is the key's 30-day access-period expiry.
- `GET /v1/models` requires auth, exposes `architecture.output_modalities`; exclude entries with `"decision"` (`Clef`, `d3`, `d3-flash`) and other non-chat entries. It exposes no pricing; cheapest tier (0.035/0.07 pts per M) includes `MiniCPM5-2B`, `MiniCPM-V-4.7-1B`, `Gemma-4-31B-IT`, `Qwen3.8-27B`. Official page adds `DeepSeek-V4.1-Flash` and `Qwen4-35B-A3B` on 2026-12-16.
- Minimal probe: `max_tokens: 1`, `stream: false`, short prompt, cheapest visible chat model; env override convention `TOKENLAB_PROBE_MODEL` (TokenTracker). Cost is ~$0.00001 (order 1e-6 pts); gate/cache probes.
- Errors: 401 invalid/expired key (`invalid_api_key`), 403 access period ended, 429 points exhausted or RPM limit (with `Retry-After`), 5xx transient (retry after a few seconds); error responses carry no budget headers.
- No free usage/balance endpoint exists as of 2026-12-18: `/v1/usage`, `/v1/credits`, `/v1/balance`, `/v1/quota`, `/v1/me`, `/v1/key` all return 404.
