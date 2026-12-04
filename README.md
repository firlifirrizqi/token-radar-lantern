# Lantern — token launch radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/firlifirrizqi/token-radar-lantern/rank.svg)](https://make.fun/c/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/firlifirrizqi/token-radar-lantern/reward.svg)](https://make.fun/c/token-radar-01)

Lantern ranks 198 pre-token protocols in the sealed DefiLlama snapshot
(14 Nov 2026) by expected implied value — what a token would be worth if the
protocol launched one, valued from a fit over the protocols whose tokens
already trade — and gives every protocol a costed farm plan ending in a net
dollars-per-hour verdict.

## The model (lantern-1)

```
expected = exp(a) x TVL^b x growth x maturity x token odds
```

- **Value fit**: ordinary least squares of ln(mcap) on ln(tvl) over the 128
  live-token protocols with a market cap above zero, fitted at build time
  (`a` ≈ 6.96, `b` ≈ 0.52 — the dashboard prints the fitted numbers). A big
  protocol's token is worth less per TVL dollar than a small one's.
- **Growth**: `1 + clamp(change_7d, -60, 120) / 100 x 0.5`.
- **Maturity**: `0.6 + min(age_days, 1095) / 1095 x 0.4` (unknown age: 365d).
- **Token odds**: the category's smoothed live share
  `(live+1)/(live+pre+2)`, falling with age — odds from the peers' record,
  not a prediction.
- **Range**: low–high from the fit's residual spread. A range, not a
  false-precise point.

Every term is fitted and tested held out at build time (leave-one-out, an
80/20 split by slug, and a walk-forward split by listing date, all in log
space, predicting live protocols' market caps from TVL alone). The fit beats
the flat-ratio baseline on all three tests (leave-one-out median error x3.40
vs x5.07; split x3.03; walk-forward x3.01). A category-ratio term was tried
and dropped — it did not beat the fit held out.

## Coverage

- **40/40 watchlist** (the floor), plus 158 early rows below the floor that
  pass the watchlist's own rule: 198 ranked rows in all.
- **144 pre-token protocols are set aside, not ranked**: bridges, CEXes,
  liquid staking products, versioned pools and wrapped/staked products of
  tokens that already trade — each counted with its reason in the
  dashboard's integrity strip. A wrapped product's value already trades, so
  ranking it as a launch would miss the point.
- **258 protocols record a symbol but no CoinGecko id or market cap**
  (mostly versioned pools of a token that trades): counted, not ranked.
- **158 live-token protocols** are shown apart with their market caps; the
  top 50 appear in the dashboard's Live token tab. They are never ranked.
- All 758 protocols in the snapshot are accounted for.

## The dashboard

`dashboard/` is a static page (no network): a sortable, filterable board
beside a detail panel in one frame, with the model recomputed in the page
(`impliedOf`, `farmSteps`, `actionFor`, `farmVerdict`) so the code and the
board agree. Each farm plan has six steps with cost and time, and ends in a
verdict: net cash per hour of attention, before any token value.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

`main.ts` (Node 22, standard library only) reads `/input/snapshot.json`,
writes `/output/board.json` and `/output/data.js`, copies `dashboard/` and
`screenshots/`, and writes `/output/dossier.json` last. Two runs are
byte-identical.

## Language

A protocol "records no token (DefiLlama, 14 Nov 2026)". That is the record,
never a claim that it has none, and nothing here predicts whether or when a
token launches.
