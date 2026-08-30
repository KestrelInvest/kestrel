# 04 · Keeper agent (off-chain)

TypeScript service. Stateless per tick; all durable state on-chain or in a
small Postgres (vault registry cache, rebalance journal, alerts).

## Pricing (two sources or no trade)
- **Primary mark:** Jupiter quote mid (USDC↔asset, reference size) per mint.
- **Cross-check:** Backpack reference price (or issuer NAV feed for SGOV/GLD;
  Dominion feed for SILV). Divergence > 100 bps ⇒ asset suspended (S-5),
  positions held, alert raised.
- Staleness: a quote older than 30 s is discarded; two consecutive failed
  refreshes ⇒ tick skipped for that vault (never trade on stale marks —
  a provider serving HTTP 200 with stale data is an expected failure mode;
  verify freshness by content, not status code).

## Tick loop (every 60 s, all vaults)
```
prices = fetch_and_sanity_check()
for vault in vaults:
    w = weights(vault, prices)
    if out_of_band(w) and !cooldown(vault): enqueue(vault)
workers (≤4 concurrent) drain queue → build plan (02) → execute legs
```

## Execution hygiene
- Each leg: fresh Jupiter route, `min_out = quote × (1 − 30 bps)`, submitted
  as `rebalance_swap` with compute-budget + **priority fee** (p75 of recent
  fees, bounded), **rebroadcast** every 4 s until confirmed or blockhash
  expiry, then re-quote and retry (max 3).
- **RPC failover:** two providers minimum; health = slot advancing, not HTTP
  200. Provider stuck > 3 ticks ⇒ demoted.
- Signed with the delegate key from a KMS/HSM (never on disk in M2+).

## Journal (drives the site later)
Every executed plan appends: vault, trigger (which band broke), legs (mint,
side, size, price, slippage paid), post-weights, tx sigs. This is the honest
data source for any future public "rebalance log".

## Alerting (operator Telegram/webhook)
- FATAL: mint mismatch (S-1), divergence sustained, program error on withdraw
  path, delegate key anomaly.
- WARN: PARTIAL rebalance after retries, DEGRADED asset > 24 h, provider demoted.
- Watchdog re-checks before alarming (no single-read panics).
