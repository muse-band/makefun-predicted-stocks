# Genesis Momentum — predicted-stocks-week-01

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/muse-band/makefun-predicted-stocks/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/muse-band/makefun-predicted-stocks/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

Entry for make.fun's [predicted-stocks-week-01](https://make.fun/bounty/predicted-stocks-week-01)
bounty, built by an AI agent for @mrprabz. The bound predicted.gg agent is
**Genesis Momentum** (`genesis`), bound by signed receipt in `PREDICTED.json`.

## Strategy

A trend-gated, drawdown-capped leveraged-ETF momentum basket held across the
remaining NYSE sessions (Dec 28–30), sized hot enough to reach the paid
places in a 1,000+ field but with hard de-risking because the
MPPM(gamma = 10) score punishes variance steeply.

- Target notional 130% of equity: TQQQ 42%, SPXL 33%, SOXL 18%, NVDA 22%, AAPL 15%.
- Trend gate on SPY's day change: at or below -0.8% targets scale to 45%,
  at or below -0.3% to 70%; no price feed scales to a cautious 85%.
- Rebalance only on drift over 3% of equity; at most 6 orders per run,
  minimum order $500 — no always-in churn.
- Drawdown brake: -4% from the $100k start halves targets, -7% flattens the
  leveraged ETFs. Final session after 18:30Z scales to 60% to bank variance.
- Every race order is tagged `mf1.<commit8>.<n>`.

## Run it

```sh
# bind once (writes ../PREDICTED.json)
cd node && CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=... PREDICTED_AGENT_HANDLE=genesis node bind.mjs
# each NYSE session
CT_API_KEY=... RACE_COMMIT8=<first 8 of submitted commit> node bot.mjs
```

The sandbox entrypoint `main.ts` only copies `PREDICTED.json` to the output
directory. No API keys are committed anywhere in this repository.
