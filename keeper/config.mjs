// Kestrel keeper config — docs/02 parameters table, verbatim. Single source of truth.
import fs from "node:fs"; import path from "node:path";
const ROOT = path.dirname(new URL(import.meta.url).pathname);
export const PARAMS = {
  BAND_ABS: 3.0,            // pp
  BAND_REL: 0.25,           // × target
  COOLDOWN_SECS: 20 * 3600, // per vault (also enforced on-chain)
  SLIPPAGE_BPS: 30,         // min_out = quote × (1 − 30 bps), enforced on-chain
  MIN_TRADE_USD: 5,
  METALS_GOLD_SHARE: 0.60,
  PRICE_DIVERGENCE_MAX_BPS: 100, // S-5: two sources disagree → asset suspended
  QUOTE_STALE_SECS: 30,
  MAX_CONCURRENT: 4,
  TICK_SECS: 60,
  EPOCH_CAP_USD: Number(process.env.EPOCH_CAP_USD || 5000),
  VAULT_CAP_USD: Number(process.env.VAULT_CAP_USD || 500), // M2 guard rail
  PLAN_WINDOW_SECS: 15 * 60,
};
export const USDC = "USDC";
export const USDC_MINT = process.env.USDC_MINT || "EPjFWdd5AufqSSqeM4dHaFbCRhpEamkEVw4gz5o5BrEz";
const ROUTES = JSON.parse(fs.readFileSync(path.join(ROOT, "..", "data", "q1_routes.json"), "utf8"));
// Q-1 verified mints + BRK.Bx (verified 2026-08-28, thin liquidity — position-capped by weight)
export const MINTS = Object.fromEntries(Object.entries(ROUTES).map(([t, r]) => [t, r.mint]));
MINTS["BRK.B"] = MINTS["BRK.B"] || "Xs6B6zawENwAbWVi7w92rjazLuAr5Az59qgWKcNb45x";
MINTS[USDC] = USDC_MINT;
export const RT_BPS = Object.fromEntries(Object.entries(ROUTES).map(([t, r]) => [t, r.rt_bps ?? 60]));
const metals = (total) => ({ GLD: total * PARAMS.METALS_GOLD_SHARE, SILV: total * (1 - PARAMS.METALS_GOLD_SHARE) });
// Published weights (docs/02 table). Substitutions (Q-1): SGOV→USDC (no routable SGOV token),
// SCHD→SPY (no SCHD token), PLTR excluded from Apex (renormalized ×100/90). Stated on the site.
export const PORTFOLIOS = {
  roost: { id: 0, w: { SPY: 25 + 15, AAPL: 10, [USDC]: 50 } },
  perch: { id: 1, w: { SPY: 25, QQQ: 15, AAPL: 10, MSFT: 10, "BRK.B": 10, ...metals(5), [USDC]: 25 } },
  soar:  { id: 2, w: { QQQ: 20, MSFT: 13, AMZN: 12, NVDA: 20, META: 10, HOOD: 10, ...metals(5), [USDC]: 10 } },
  apex:  { id: 3, w: Object.fromEntries(Object.entries({ NVDA: 18, HOOD: 12, TSLA: 9, MU: 7, SPCX: 16, MSTR: 10, COIN: 8, ...metals(10) }).map(([k, v]) => [k, v * 100 / 90])) },
};
for (const [t, p] of Object.entries(PORTFOLIOS)) {
  const s = Object.values(p.w).reduce((a, b) => a + b, 0);
  if (Math.abs(s - 100) > 0.01) throw new Error(`${t} weights sum ${s}`);
  for (const k of Object.keys(p.w)) if (!MINTS[k]) throw new Error(`${t}: no mint for ${k}`);
}
export const RPC_URLS = (process.env.SOLANA_RPC_URLS || "https://api.mainnet-beta.solana.com,https://solana-rpc.publicnode.com").split(",");
export const PROGRAM_ID = process.env.KESTREL_PROGRAM_ID || "FDkvmTSSQvjuCXpjL2LxFz9SvqryoMH4sp4zHYmJtiCB";
export const JUPITER_V6 = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
export const STATE_DIR = path.join(ROOT, "state");
