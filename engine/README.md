# M0 paper engine

Runs `docs/02-portfolio-math.md` verbatim against live Jupiter prices, with the
Q-1 measured round-trip costs as the paper execution friction. State + full
decision journal per vault in `engine/state/*.json`.

    node engine/paper.mjs init <roost|perch|soar|apex> <usd>
    node engine/paper.mjs tick     # cron-able: mark → drift check → rebalance
    node engine/paper.mjs status

Initialized 2026-08-20 with $10k per tier. Friction on initial allocation:
Roost $2.46 · Perch $7.09 · Soar $16.61 · Apex $12.80 — real microstructure,
not zero-cost fantasy. Verify vs the 30bps slippage budget over time.
