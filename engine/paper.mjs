#!/usr/bin/env node
/**
 * M0 paper engine — runs 02-portfolio-math verbatim against LIVE prices.
 *
 *   node engine/paper.mjs init <roost|perch|soar|apex> <usd>
 *   node engine/paper.mjs tick            # all vaults: mark, drift, maybe rebalance
 *   node engine/paper.mjs status
 *
 * Paper execution model: legs fill at live mark ± half the MEASURED round-trip
 * loss for that mint (data/q1_routes.json, $500 Jupiter round-trips) — so paper
 * P&L carries the real microstructure cost of this exact universe, not zero
 * friction. Every decision (including "in band, no action") is journaled.
 */
import fs from "node:fs";
import path from "node:path";
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname));
const STATE_DIR = path.join(ROOT, "state");
const ROUTES = JSON.parse(fs.readFileSync(path.join(ROOT, "..", "data", "q1_routes.json"), "utf8"));

// ── config (02 §parameters) ─────────────────────────────────────────────
const BAND_ABS = 3.0;          // pp
const BAND_REL = 0.25;         // × target
const COOLDOWN_H = 20;
const MIN_TRADE_USD = 5;
const METALS_GOLD = 0.60;
const USDC = "USDC";           // cash sleeve (Q-1: SGOV tokenizations unroutable)

// Published targets with Q-1 substitutions applied:
//   SCHD→SPY, BRK.B→SPY, SGOV→USDC, PLTR excluded (Apex renormalized ×100/90).
function metals(total) { return { GLD: total * METALS_GOLD, SILV: total * (1 - METALS_GOLD) }; }
const PORTFOLIOS = {
  roost: { SPY: 25 + 15, AAPL: 10, [USDC]: 50 },
  perch: { SPY: 25 + 10, QQQ: 15, AAPL: 10, MSFT: 10, ...metals(5), [USDC]: 25 },
  soar:  { QQQ: 20, MSFT: 13, AMZN: 12, NVDA: 20, META: 10, HOOD: 10, ...metals(5), [USDC]: 10 },
  apex:  Object.fromEntries(Object.entries({ NVDA: 18, HOOD: 12, TSLA: 9, MU: 7, SPCX: 16, MSTR: 10, COIN: 8, ...metals(10) })
           .map(([k, v]) => [k, v * 100 / 90])),
};
for (const [tier, w] of Object.entries(PORTFOLIOS)) {
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.01) throw new Error(`${tier} weights sum ${sum}`);
}

const mintOf = (t) => (t === USDC ? null : ROUTES[t].mint);
const rtBps = (t) => (t === USDC ? 0 : (ROUTES[t].rt_bps ?? 60));

// ── live prices (Jupiter price v3; USD) ─────────────────────────────────
async function prices(tickers) {
  const mints = tickers.filter((t) => t !== USDC).map(mintOf);
  const out = { [USDC]: 1 };
  for (let i = 0; i < mints.length; i += 20) {
    const ids = mints.slice(i, i + 20).join(",");
    const r = await fetch(`https://lite-api.jup.ag/price/v3?ids=${ids}`, { headers: { "User-Agent": "kestrel-m0" } });
    if (!r.ok) throw new Error(`price api ${r.status}`);
    const j = await r.json();
    for (const [mint, row] of Object.entries(j)) {
      const t = Object.keys(ROUTES).find((k) => ROUTES[k].mint === mint);
      const px = row?.usdPrice ?? row?.price;
      if (t && px > 0) out[t] = Number(px);
    }
  }
  const missing = tickers.filter((t) => !(t in out));
  if (missing.length) throw new Error(`no price for ${missing.join(",")} — freshness-by-content: refuse to mark`);
  return out;
}

// ── vault state ─────────────────────────────────────────────────────────
const stFile = (tier) => path.join(STATE_DIR, `${tier}.json`);
const load = (tier) => JSON.parse(fs.readFileSync(stFile(tier), "utf8"));
const save = (tier, s) => fs.writeFileSync(stFile(tier), JSON.stringify(s, null, 1));
const nav = (s, px) => Object.entries(s.units).reduce((a, [t, u]) => a + u * px[t], 0);
const weights = (s, px) => { const N = nav(s, px); return Object.fromEntries(Object.entries(s.units).map(([t, u]) => [t, (u * px[t] / N) * 100])); };
function outOfBand(w, targets) {
  const out = [];
  for (const [t, wt] of Object.entries(targets)) {
    const wa = w[t] ?? 0;
    const band = Math.max(BAND_ABS, BAND_REL * wt);
    if (Math.abs(wa - wt) > band) out.push({ t, wa: +wa.toFixed(2), wt, band: +band.toFixed(2) });
  }
  return out;
}

// Full re-true-up: sells first then buys, min-trade skip, paper fills at
// mark ± rt/2. Returns executed legs.
function rebalance(s, px, targets, reason) {
  const N = nav(s, px);
  const w = weights(s, px);
  const legs = [];
  for (const [t, wt] of Object.entries(targets)) {
    if (t === USDC) continue;                       // cash is the residual
    const deltaUsd = ((wt - (w[t] ?? 0)) / 100) * N;
    if (Math.abs(deltaUsd) < MIN_TRADE_USD) continue;
    legs.push({ t, deltaUsd });
  }
  legs.sort((a, b) => a.deltaUsd - b.deltaUsd);     // sells (negative) first
  const fills = [];
  for (const { t, deltaUsd } of legs) {
    const half = rtBps(t) / 2 / 10000;
    if (deltaUsd < 0) {                              // sell t → USDC
      const units = Math.min(s.units[t] ?? 0, (-deltaUsd) / px[t]);
      const proceeds = units * px[t] * (1 - half);
      s.units[t] = (s.units[t] ?? 0) - units;
      s.units[USDC] = (s.units[USDC] ?? 0) + proceeds;
      fills.push({ side: "SELL", t, usd: +(units * px[t]).toFixed(2), costBps: rtBps(t) / 2 });
    } else {                                         // buy t with USDC
      const spend = Math.min(s.units[USDC] ?? 0, deltaUsd);
      if (spend < MIN_TRADE_USD) continue;
      const units = (spend / px[t]) * (1 - half);
      s.units[USDC] -= spend;
      s.units[t] = (s.units[t] ?? 0) + units;
      fills.push({ side: "BUY", t, usd: +spend.toFixed(2), costBps: rtBps(t) / 2 });
    }
  }
  s.lastRebalance = Date.now();
  const after = weights(s, px);
  const residual = outOfBand(after, targets).filter((o) => Math.abs(o.wa - o.wt) > 1);
  s.journal.push({
    at: new Date().toISOString(), event: "REBALANCE", reason, nav: +N.toFixed(2),
    legs: fills, partial: residual.length ? residual : undefined,
  });
  return fills;
}

// ── commands ────────────────────────────────────────────────────────────
const [, , cmd, a1, a2] = process.argv;
if (cmd === "init") {
  const tier = a1, usd = Number(a2 || 10000);
  if (!PORTFOLIOS[tier]) { console.error("unknown tier"); process.exit(2); }
  const targets = PORTFOLIOS[tier];
  const px = await prices(Object.keys(targets));
  const s = { tier, createdAt: new Date().toISOString(), units: { [USDC]: usd }, lastRebalance: 0, journal: [] };
  s.journal.push({ at: new Date().toISOString(), event: "INIT", usd, prices: px });
  const fills = rebalance(s, px, targets, "initial-allocation");
  save(tier, s);
  console.log(`${tier}: initialized $${usd} → ${fills.length} legs, NAV $${nav(s, px).toFixed(2)}`);
  console.table(Object.entries(weights(s, px)).map(([t, w]) => ({ t, w: +w.toFixed(2), target: +(targets[t] ?? 0).toFixed(2) })));
} else if (cmd === "tick") {
  for (const tier of Object.keys(PORTFOLIOS)) {
    if (!fs.existsSync(stFile(tier))) continue;
    const s = load(tier);
    const targets = PORTFOLIOS[tier];
    const px = await prices(Object.keys(targets));
    const w = weights(s, px);
    const oob = outOfBand(w, targets);
    const cooldownLeft = s.lastRebalance + COOLDOWN_H * 3600e3 - Date.now();
    if (!oob.length) {
      s.journal.push({ at: new Date().toISOString(), event: "TICK", nav: +nav(s, px).toFixed(2), inBand: true });
      console.log(`${tier}: in band · NAV $${nav(s, px).toFixed(2)}`);
    } else if (cooldownLeft > 0) {
      s.journal.push({ at: new Date().toISOString(), event: "TICK", nav: +nav(s, px).toFixed(2), queued: oob, cooldownMin: Math.round(cooldownLeft / 60000) });
      console.log(`${tier}: OUT OF BAND ${oob.map((o) => o.t).join(",")} but cooldown ${Math.round(cooldownLeft / 60000)}m — queued`);
    } else {
      const fills = rebalance(s, px, targets, `drift:${oob.map((o) => `${o.t} ${o.wa} vs ${o.wt}±${o.band}`).join("; ")}`);
      console.log(`${tier}: REBALANCED ${fills.length} legs (${oob.map((o) => o.t).join(",")})`);
    }
    save(tier, s);
  }
} else if (cmd === "status") {
  for (const tier of Object.keys(PORTFOLIOS)) {
    if (!fs.existsSync(stFile(tier))) continue;
    const s = load(tier);
    const targets = PORTFOLIOS[tier];
    const px = await prices(Object.keys(targets));
    const N = nav(s, px);
    const init = s.journal.find((j) => j.event === "INIT")?.usd ?? 0;
    console.log(`\n== ${tier} == NAV $${N.toFixed(2)} (${((N / init - 1) * 100).toFixed(2)}% since init ${s.createdAt.slice(0, 10)}) · ${s.journal.filter((j) => j.event === "REBALANCE").length} rebalances`);
    const w = weights(s, px);
    for (const [t, wt] of Object.entries(targets)) console.log(`  ${t.padEnd(5)} ${(w[t] ?? 0).toFixed(2).padStart(6)}% target ${wt.toFixed(2)}%`);
  }
} else { console.error("usage: paper.mjs init <tier> <usd> | tick | status"); process.exit(2); }
