// Two-source marking. Never trust HTTP 200: freshness by content, divergence gate.
import { MINTS, USDC, PARAMS } from "./config.mjs";
const last = new Map(); // ticker → {px, at, payloadHash}
async function getJSON(url) {
  const r = await fetch(url, { headers: { "User-Agent": "kestrel-keeper/0.1", accept: "application/json" } });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}
export async function mark(tickers) {
  const want = tickers.filter((t) => t !== USDC);
  const mints = want.map((t) => MINTS[t]);
  const out = { [USDC]: 1 }, suspended = {}, now = Date.now();
  // primary: Jupiter price v3
  const jup = {};
  for (let i = 0; i < mints.length; i += 20) {
    const j = await getJSON(`https://lite-api.jup.ag/price/v3?ids=${mints.slice(i, i + 20).join(",")}`);
    for (const [m, row] of Object.entries(j)) { const p = Number(row?.usdPrice ?? row?.price); if (p > 0) jup[m] = p; }
  }
  // cross-check: DexScreener
  const dex = {};
  for (let i = 0; i < mints.length; i += 30) {
    try {
      const arr = await getJSON(`https://api.dexscreener.com/tokens/v1/solana/${mints.slice(i, i + 30).join(",")}`);
      for (const p of arr || []) { const m = p.baseToken?.address, px = Number(p.priceUsd), liq = Number(p.liquidity?.usd || 0); if (m && px > 0 && (!dex[m] || liq > dex[m].liq)) dex[m] = { px, liq }; }
    } catch (e) { /* cross-check unavailable → handled below */ }
  }
  for (const t of want) {
    const m = MINTS[t]; const a = jup[m]; const b = dex[m]?.px;
    if (!(a > 0)) { suspended[t] = "no-primary"; continue; }
    if (b > 0) {
      const div = Math.abs(a / b - 1) * 1e4;
      if (div > PARAMS.PRICE_DIVERGENCE_MAX_BPS) { suspended[t] = `divergence ${div.toFixed(0)}bps (jup ${a} vs dex ${b})`; continue; }
    } else { suspended[t] = "no-crosscheck"; continue; } // two sources or no trade
    // freshness by content: identical primary payload twice in a row beyond stale window = stale
    const prev = last.get(t);
    if (prev && prev.px === a && now - prev.at > PARAMS.QUOTE_STALE_SECS * 1000 * 4) { suspended[t] = "stale-identical"; continue; }
    if (!prev || prev.px !== a) last.set(t, { px: a, at: now });
    out[t] = a;
  }
  return { px: out, suspended, at: now };
}
