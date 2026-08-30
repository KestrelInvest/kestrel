# 08 — Q-1 Mint & Routability Verification (2026-08-26)

First M0 task from 07-open-questions: does every ticker in the four portfolios exist as a
**real, verified, liquid, tokenized asset on Solana**? Method: Jupiter token search (verified
flag + liquidity), cross-checked by issuer naming pattern. Liquidity figures are point-in-time.

## PASS — 17 of 19 tickers verified

| Ticker | Real instrument | Mint (prefix) | Issuer | Liquidity |
|---|---|---|---|---|
| SPY | SPYx — SP500 xStock | XsoCS1… | Backed (xStocks) | $1.77M |
| QQQ | QQQx — Nasdaq xStock | Xs8S1u… | Backed | $1.79M |
| AAPL | AAPLx — Apple xStock | XsbEhL… | Backed | $150k |
| MSFT | MSFTx | Xspzc… | Backed | $206k |
| BRK.B | BRK.Bx | Xs6B6z… | Backed | **$26k ⚠️ thin** |
| GLD | GLDx — Gold xStock | Xsv9hR… | Backed | $215k |
| AMZN | AMZNx | Xs3eBt… | Backed | $165k |
| NVDA | NVDAx | Xsc9qv… | Backed | $1.38M |
| META | METAx — Meta xStock | Xsa62P… | Backed | **$66k ⚠️ thin-ish** |
| HOOD | HOODx | XsvNBA… | Backed | $169k |
| PLTR | PLTRx | XsoBhf… | Backed | $60k ⚠️ |
| TSLA | TSLAx | XsDoVf… | Backed | $868k |
| MU | MU — Backpack Securities | MUxEsU… | Backpack | $1.66M |
| SPCX | SPCXx — SpaceX xStock | Xs3oZw… | Backed | $1.21M |
| MSTR | MSTRx | XsP7xz… | Backed | $619k |
| COIN | COINx | Xs7Zdz… | Backed | $800k |
| SILV | SILV — Dominion Silver | SiLVFM… | Dominion | $458k |

## FAIL — 2 tickers do not exist in investable form

- **SCHD** (Roost 15%): no tokenized version exists. Top search hit is "Schrödinger," a $2.9k
  memecoin. **Substitution needed** — options: fold into SPYx (simplest), or split SPYx/SGOV-sub.
- **SGOV** (Roost 50% / Perch 25% / Soar 10%): no liquid tokenized SGOV. TBLLx (TBLL xStock)
  exists and is verified but has **$1 of liquidity** — dead. **Substitute: USDY (Ondo US Dollar
  Yield, verified, $2.79M liquidity)** for the yield-bearing cash sleeve, or plain USDC (no yield).

## Impersonator traps found (validates fail-closed S-1/S-2)

- `META` → **MetaDAO** ($2.3M liq, verified, entirely the wrong asset) — ticker-match alone is
  NEVER sufficient, even with liquidity + verified flag.
- `SCHD` → "Schrödinger" memecoin. `AAPLX` → "AppleAI.xStock +token" fake. `USDY` → multiple
  "US Debt Yield" memecoin fakes. `SGOV` → "S-GOV" $2.6k fake.
- Rule confirmed: require issuer-pattern match (Backed = `Xs` mint prefix + "xStock" name;
  Backpack = "— Backpack Securities" name; Dominion = known mint), verified flag, AND a
  liquidity floor. Any one alone is spoofable.

## Follow-ups

1. **Site copy discrepancy (operator decision):** the site attributes holdings to "Backpack
   Securities," but the liquid instruments are ~15/17 **Backed xStocks**, plus MU (Backpack)
   and SILV (Dominion). Copy should eventually say "tokenized via Backed xStocks, Backpack
   Securities, and Dominion" or equivalent.
2. Depth checks (S-4: ≤150bps impact at 5× typical trade) still to run per-mint — BRK.Bx,
   METAx, PLTRx are the ones at risk of failing.
3. Roost redesign decision: SCHD-15% substitution + SGOV→USDY swap changes Roost's published
   weights — needs operator sign-off before the paper engine uses it.
