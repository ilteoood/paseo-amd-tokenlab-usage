# Ticket 01: Token Lab probe contract — models, pricing, headers, errors

Parent: [map](../map.md)
Type: `wayfinder:research` (AFK)
Status: open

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
