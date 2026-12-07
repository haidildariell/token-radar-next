# Token Radar v2 — Deep Field

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/haidildariell/token-radar-next/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/haidildariell/token-radar-next/reward.svg)](https://make.fun/bounty/token-radar-01)

https://make.fun/bounty/token-radar-01

A make.fun bounty entry: the best token launch radar. The program reads the sealed
DefiLlama snapshot (758 protocols, 40 on the watchlist), ranks all 289 rankable
pre-token protocols by a fitted implied value, and hands in a dashboard with a
detail view and farm plan for every row.

## The model (radar-2)

Implied value is fitted from the snapshot's own listed peers, never assumed:

- **Fitted base** — log-log fit of market cap on TVL over the 128 listed protocols
  that record both: `ln(mcap) = 6.9646 + 0.5223 × ln(TVL)`, times a category
  adjustment (category median mcap/TVL ÷ global median 0.214, capped 0.50–2.00).
- **Growth** — `1 + 0.5 × clamp(7-day TVL change, −60%, +120%)`.
- **Maturity** — `0.6 + 0.4 × min(age, 3y) / 3y`.
- **Listing odds** — empirical share of peers that record a token, by age band,
  smoothed toward the 0.55 prior; enters as a tilt, `0.5 + odds`.
- **Implied** = fitted × growth × maturity × (0.5 + odds).

## Held-out validation (measured, not claimed)

The log-log fit was held out twice on the snapshot's own listed peers: median
absolute log error 1.24 (about ×3.5) on a slug-parity split and 1.07 (about ×2.9)
on a sorted-half split. Listing odds score AUC 0.64 from age alone; TVL alone
scores 0.53. The board is therefore a **relative ranking, never a price forecast**.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22+, standard library only. The program writes `board.json`, `data.js`,
`dashboard/`, `screenshots/` and `dossier.json` to the output directory, runs a
9-check self-test on the board, and refuses to write a board the gate would
refuse.
