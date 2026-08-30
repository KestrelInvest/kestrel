# 06 · Milestones

## M0 — Paper engine (1–2 weeks)
TS engine, live prices, simulated vaults. Runs the exact 02 algorithm and
writes the journal. Exit: 30 days of clean sim across all 4 portfolios, zero
unexplained band breaches; parameters tuned (band/cooldown churn ≤ target).

## M1 — Devnet end-to-end (2–3 weeks)
Anchor program (03) with mock mints; keeper drives real `rebalance_swap` CPIs
against a devnet AMM stub; frontend: open vault → deposit → select → watch →
withdraw. Exit: full lifecycle green including every negative test (delegate
tries every forbidden thing and fails; withdraw always succeeds).

## M2 — Guarded mainnet pilot
Real mints, real Jupiter, **per-vault cap ($500)**, allowlisted early-cohort
wallets (the site's early-access list), delegate key in KMS, upgrade authority
multisig+timelock, external review of I-1…I-9 first. Exit criteria to lift
caps: 60 days, zero invariant violations, slippage p95 ≤ budget.

## M3 — Fees & $KESTREL utility
25–50 bps/yr AUM accrual (accounting first, collection later), fee discount
paid in $KESTREL, governance hooks for portfolio versions, priority access
gating. Site claims stay "in design" until this ships.

## Non-goals until after M3
Custom portfolios, DCA automation, multi-chain, lending/margin, mobile apps.
