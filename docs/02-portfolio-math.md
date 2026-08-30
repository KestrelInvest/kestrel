# 02 · Portfolio math

## Targets (verbatim from the published site — the spec's ground truth)
| | Roost (Conservative) | Perch (Moderate) | Soar (Growth) | Apex (Aggressive) |
|---|---|---|---|---|
| SPY | 25 | 25 | — | — |
| SCHD | 15 | — | — | — |
| QQQ | — | 15 | 20 | — |
| AAPL | 10 | 10 | — | — |
| MSFT | — | 10 | 13 | — |
| BRK.B | — | 10 | — | — |
| AMZN | — | — | 12 | — |
| NVDA | — | — | 20 | 18 |
| META | — | — | 10 | — |
| HOOD | — | — | 10 | 12 |
| PLTR | — | — | — | 10 |
| TSLA | — | — | — | 9 |
| MU | — | — | — | 7 |
| SPCX | — | — | — | 16 |
| MSTR | — | — | — | 10 |
| COIN | — | — | — | 8 |
| **Metals sleeve** | — | 5 | 5 | 10 |
| SGOV | 50 | 25 | 10 | — |
| **Sum** | 100 | 100 | 100 | 100 |

### Metals sleeve (gold & silver)
The published sleeve weight splits **GLD 60 / SILV 40** (gold: deeper market,
lower vol — the anchor; silver: higher-beta satellite). So Perch 5% = GLD 3.0 /
SILV 2.0; Soar 5% = GLD 3.0 / SILV 2.0; Apex 10% = GLD 6.0 / SILV 4.0.
The 60/40 split is a config parameter (`metals_gold_share = 0.60`).

### Concentration cap
No single non-sleeve position may exceed **20%** target weight (hard cap,
enforced at portfolio-definition time; all published targets already comply).

## Drift & bands
Weights are computed from **live mark prices** (04 §pricing) over vault NAV.

- **Position band (the trigger):** a position is out-of-band when
  `|w_actual − w_target| > max(3.0pp, 0.25 × w_target)` — the published 3%
  absolute band, with a relative floor so small positions (e.g. SILV 2%)
  don't churn on noise.
- **Hysteresis:** once triggered, rebalance brings **every** position back to
  target (full re-true-up), not just the offender — one clean pass beats many
  partial ones.
- **Cooldown:** ≥ **20 hours** between rebalances per vault (band breach during
  cooldown queues, re-checked at expiry). Prevents oscillation in violent tape.
- **Min trade:** legs under **$5** notional or under dust thresholds are
  skipped (rounded into the largest sleeve).

## Rebalance algorithm (per vault)
```
mark = prices()                       # 04 §pricing, sanity-checked
w    = holdings_value(vault, mark) / NAV
if !any_out_of_band(w, targets) or in_cooldown(vault): return
plan = []
for asset in targets:                 # sells first, then buys
    delta_usd = (w_target − w_actual) × NAV
    if |delta_usd| < MIN_TRADE: continue
    plan.append(swap leg with side, size, min_out from quote − SLIPPAGE_BUDGET)
order plan: all sells (→USDC) before all buys (USDC→)
execute legs sequentially through rebalance_swap (03), each leg atomic
after final leg: recompute w; if any position still out-of-band by >1pp,
flag PARTIAL and retry after 1h (max 3 retries, then alert)
```
- **Slippage budget:** `min_out = quote × (1 − 30 bps)` per leg. A leg that
  can't fill inside budget aborts (on-chain check), plan continues; position
  handled by the substitution ladder (01).
- **Initial allocation** = the same algorithm with `w_actual = 100% USDC`.
- **Deposit top-ups** buy underweight positions only (no sells).
- **Withdraw-all** sells every position to USDC inside the vault (user-signed
  instruction; keeper may pre-stage quotes but the user's signature executes),
  then transfers USDC to the user.

## Parameters (single config table)
| Param | Default | Notes |
|---|---|---|
| BAND_ABS | 3.0 pp | published |
| BAND_REL | 25% of target | small-position noise floor |
| COOLDOWN | 20 h | per vault |
| SLIPPAGE_BUDGET | 30 bps | per leg, enforced on-chain via min_out |
| MIN_TRADE | $5 | per leg |
| METALS_GOLD_SHARE | 0.60 | GLD share of metals sleeve |
| MAX_POSITION_TARGET | 20% | portfolio-definition lint |
| SPREAD_MAX (S-3) | 80 bps | screening |
| IMPACT_MAX (S-4) | 150 bps @5× | screening |
| PRICE_DIVERGENCE_MAX (S-5) | 100 bps | screening/marking |
