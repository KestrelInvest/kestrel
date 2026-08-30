# 01 · Universe & screening

The universe is the set of mints a portfolio is *allowed* to hold. Screening is
**fail-closed**: an asset that cannot pass every gate does not enter, and a held
asset that later fails is exited on the next rebalance.

## Issuer allowlist
| Issuer | Assets | Note |
|---|---|---|
| Backpack Securities | tokenized U.S. equities & ETFs (SPY, QQQ, SCHD, AAPL, MSFT, BRK.B, AMZN, NVDA, META, HOOD, PLTR, TSLA, MU, SPCX, MSTR, COIN), SGOV, GLD | 1:1 backed, trade 24/7 on Solana |
| Dominion (dominion.market) | SILV | silver leg of the metals sleeve |

New issuers require a manual review (backing model, redemption path, oracle
availability) — no automatic admission in MVP.

## Screening gates (S-1 … S-6), run per mint, re-run daily
- **S-1 Mint verification.** The on-chain mint address is confirmed against the
  issuer's official registry. Hardcoded in config after first verification;
  a mismatch at runtime is a fatal keeper alert, never an auto-update.
- **S-2 Routability.** Jupiter returns a viable route USDC→asset and
  asset→USDC for the reference trade size (see 02 §sizing).
- **S-3 Spread.** Round-trip quoted cost (buy+sell, reference size) ≤ **80 bps**.
- **S-4 Depth.** Price impact at 5× reference size ≤ **150 bps**.
- **S-5 Price sanity.** Jupiter mid vs Backpack (or issuer) reference price
  divergence ≤ **100 bps**; sustained divergence (>15 min) suspends the asset.
- **S-6 Token program hygiene.** Plain SPL token (or verified Token-2022
  extension set with no transfer-hook/fee surprises); freeze authority
  documented and accepted per issuer.

## Substitution ladder (what happens when a gate fails)
An asset failing S-2..S-5 at rebalance time is **not traded** that cycle:
1. If the vault already holds it: hold (do not force-exit into bad liquidity),
   flag `DEGRADED`, alert.
2. If buying is required (initial allocation / inflow): route that weight to
   the portfolio's **fallback sleeve** — SGOV for defensive sleeves, USDC for
   equity sleeves — and mark the position `PENDING_ENTRY`.
3. `DEGRADED`/`PENDING_ENTRY` persisting > 7 days triggers a manual review to
   amend the portfolio definition (published change, versioned).

## Universe change control
Portfolio definitions are versioned (`portfolio_version` on-chain). Weight or
membership changes publish to the site before activation; vaults migrate on
their next rebalance, never retroactively.
