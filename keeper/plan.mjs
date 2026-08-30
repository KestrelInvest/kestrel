// Pure portfolio math — docs/02, verbatim. No I/O.
import { PARAMS, USDC } from "./config.mjs";
export const nav = (units, px) => Object.entries(units).reduce((a, [t, u]) => a + u * (px[t] ?? 0), 0);
export function weights(units, px) { const N = nav(units, px); return Object.fromEntries(Object.entries(units).map(([t, u]) => [t, N ? (u * (px[t] ?? 0) / N) * 100 : 0])); }
export function bandFor(target) { return Math.max(PARAMS.BAND_ABS, PARAMS.BAND_REL * target); }
export function outOfBand(w, targets) {
  const out = [];
  for (const [t, wt] of Object.entries(targets)) { const wa = w[t] ?? 0; const band = bandFor(wt); if (Math.abs(wa - wt) > band) out.push({ t, wa: +wa.toFixed(2), wt: +wt.toFixed(2), band: +band.toFixed(2) }); }
  return out;
}
export const inCooldown = (lastRebalanceMs, nowMs = Date.now()) => nowMs - lastRebalanceMs < PARAMS.COOLDOWN_SECS * 1000;
/** Full re-true-up plan: sells (→USDC) first, then buys (USDC→). Skips legs < MIN_TRADE. */
export function buildPlan(units, px, targets, suspended = {}) {
  const N = nav(units, px); const w = weights(units, px); const legs = [];
  for (const [t, wt] of Object.entries(targets)) {
    if (t === USDC) continue;
    if (suspended[t]) { legs.push({ t, skipped: suspended[t] }); continue; }
    const deltaUsd = ((wt - (w[t] ?? 0)) / 100) * N;
    if (Math.abs(deltaUsd) < PARAMS.MIN_TRADE_USD) continue;
    legs.push({ t, side: deltaUsd < 0 ? "SELL" : "BUY", usd: +Math.abs(deltaUsd).toFixed(2), units: +(Math.abs(deltaUsd) / px[t]).toFixed(9) });
  }
  const active = legs.filter((l) => !l.skipped).sort((a, b) => (a.side === b.side ? b.usd - a.usd : a.side === "SELL" ? -1 : 1));
  return { nav: +N.toFixed(2), legs: active, skipped: legs.filter((l) => l.skipped) };
}
export const minOut = (quoteOut) => Math.floor(quoteOut * (1 - PARAMS.SLIPPAGE_BPS / 1e4));
export function residualAfter(units, px, targets) { return outOfBand(weights(units, px), targets).filter((o) => Math.abs(o.wa - o.wt) > 1); }
