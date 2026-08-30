# 00 · Overview

## What the MVP is
One user connects a Solana wallet, opens a **vault they own**, deposits USDC,
picks one of four published portfolios (Roost / Perch / Soar / Apex), and from
that moment the **Kestrel keeper** executes and maintains the target allocation:
initial buy-in, drift monitoring, and band-triggered rebalancing — 24/7, with
tokenized U.S. equities/ETFs (Backpack Securities), tokenized Treasuries
(SGOV), and tokenized metals (GLD; SILV by Dominion). The user can withdraw
everything, at any time, with only their own signature.

## What the MVP is not
- No fee collection (accounting stub only — M3).
- No $KESTREL token contract (utility design only — M3).
- No multi-portfolio blending, no custom weights, no margin, no lending.
- No mobile app; web only (app.kestrelinvest.xyz).
- No automated deposit DCA (manual deposits only).

## The one law (repeated everywhere on purpose)
> The delegate (keeper) may swap between whitelisted mints **inside** the
> user's vault. It may never withdraw, never change the destination of value
> to any account the vault does not own, and never block the user's exit.

If a feature can't be built without weakening this, the feature waits.

## System shape
```
Browser (app.kestrelinvest.xyz)
   │  wallet-adapter (user signs: open vault, deposit, select, withdraw)
   ▼
Kestrel Program (Anchor, on-chain)         Keeper (off-chain TS service)
   vault PDA per user                        price feed (Jupiter quote + Backpack cross-check)
   config: portfolio id, whitelist           drift computation per vault
   rebalance_swap (delegate-gated)  ◄──────  builds routes, submits rebalance_swap
   withdraw (user-gated)                     priority fees · rebroadcast · RPC failover
```

## Published claims this spec must honor
| Claim (live site) | Where honored |
|---|---|
| Non-custodial; agent can rebalance but never withdraw to itself | 03 invariants I-1…I-4 |
| Drift-band (3%), not calendar | 02 §bands |
| Four portfolios, exact weights | 02 §targets (verbatim from /portfolios) |
| Metals sleeve = gold & silver (GLD + SILV) | 02 §metals sleeve |
| 24/7 markets | 04 keeper runs continuously; no market-hours gate for tokenized assets |
| No minimums, no lock-ups | 03 withdraw has no threshold or cooldown |
