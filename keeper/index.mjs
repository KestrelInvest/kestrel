#!/usr/bin/env node
// Kestrel keeper — docs/04. `paper` runs the paper vaults through the SAME path (no tx).
import fs from "node:fs"; import path from "node:path";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PORTFOLIOS, MINTS, USDC, PARAMS, STATE_DIR } from "./config.mjs";
import { mark } from "./prices.mjs";
import { weights, outOfBand, buildPlan, inCooldown, residualAfter, nav } from "./plan.mjs";
import { healthy, providers } from "./rpc.mjs";
import { append, vaults, lastRebalance } from "./journal.mjs";
import { alert } from "./alerts.mjs";
import { executeLeg, pdas, DRY } from "./executor.mjs";
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const cmd = process.argv[2] || "status";
const DECIMALS = Object.fromEntries(Object.keys(MINTS).map((t) => [t, t === USDC ? 6 : 6])); // xStocks/Backpack/Dominion use 6? verified at runtime in on-chain mode

async function onchainUnits(conn, vault, tickers) {
  const units = {};
  for (const t of tickers) {
    const ata = getAssociatedTokenAddressSync(new PublicKey(MINTS[t]), vault, true);
    try { const b = await conn.getTokenAccountBalance(ata); units[t] = Number(b.value.uiAmount || 0); DECIMALS[t] = b.value.decimals; } catch { units[t] = 0; }
  }
  return units;
}
async function tickVault(v, conn) {
  const port = PORTFOLIOS[v.tier]; const tickers = Object.keys(port.w);
  const { px, suspended } = await mark(tickers);
  for (const [t, why] of Object.entries(suspended)) await alert("WARN", `suspended:${t}`, why, async () => !!(await mark([t])).suspended[t]);
  const units = v.paper ? JSON.parse(fs.readFileSync(path.join(ROOT, "..", "engine", "state", `${v.tier}.json`), "utf8")).units : await onchainUnits(conn, pdas(v.owner, port.id, v.portfolioVersion, v.wlVersion).vault, tickers);
  const missing = tickers.filter((t) => !(t in px) && !suspended[t]);
  if (missing.length) { await alert("WARN", `nomark:${v.key}`, `no mark for ${missing.join(",")} — tick skipped`); return; }
  const w = weights(units, px); const oob = outOfBand(w, port.w); const N = nav(units, px);
  const last = lastRebalance(v.key); const cool = inCooldown(last);
  if (!oob.length) { append({ vault: v.key, tier: v.tier, event: "TICK", nav: +N.toFixed(2), inBand: true }); console.log(`${v.tier}/${v.key.slice(0, 6)} in band · NAV $${N.toFixed(2)}`); return; }
  if (cool) { append({ vault: v.key, tier: v.tier, event: "TICK", nav: +N.toFixed(2), queued: oob }); console.log(`${v.tier} OUT OF BAND ${oob.map((o) => o.t).join(",")} — cooldown, queued`); return; }
  if (N > PARAMS.VAULT_CAP_USD && !v.paper) { await alert("WARN", `cap:${v.key}`, `NAV $${N.toFixed(0)} > vault cap $${PARAMS.VAULT_CAP_USD} — not trading (M2 rail)`); return; }
  const plan = buildPlan(units, px, port.w, suspended);
  append({ vault: v.key, tier: v.tier, event: "PLAN", nav: plan.nav, trigger: oob, legs: plan.legs, skipped: plan.skipped, dry: DRY || !!v.paper });
  const fills = [];
  for (const leg of plan.legs) {
    try { const r = v.paper ? { paper: true, ...leg } : await executeLeg(conn, { owner: v.owner, portfolioId: port.id, portfolioVersion: v.portfolioVersion, wlVersion: v.wlVersion }, leg, px, DECIMALS); fills.push(r); }
    catch (e) { fills.push({ ...leg, error: e.message }); await alert("WARN", `leg:${v.key}:${leg.t}`, e.message); }
  }
  const after = v.paper ? units : await onchainUnits(conn, pdas(v.owner, port.id, v.portfolioVersion, v.wlVersion).vault, tickers);
  const residual = residualAfter(after, px, port.w);
  append({ vault: v.key, tier: v.tier, event: v.paper || DRY ? "REBALANCE_DRY" : "REBALANCE", trigger: oob, legs: fills, partial: residual.length ? residual : undefined, postWeights: weights(after, px) });
  console.log(`${v.tier} ${DRY || v.paper ? "DRY " : ""}REBALANCE ${fills.length} legs${residual.length ? " PARTIAL" : ""}`);
}
async function tick() {
  const list = cmd === "paper" ? Object.keys(PORTFOLIOS).filter((t) => fs.existsSync(path.join(ROOT, "..", "engine", "state", `${t}.json`))).map((t) => ({ key: `paper:${t}`, tier: t, paper: true })) : vaults();
  const conn = cmd === "paper" ? null : await healthy();
  const q = [...list]; const workers = Array.from({ length: PARAMS.MAX_CONCURRENT }, async () => { while (q.length) { const v = q.shift(); try { await tickVault(v, conn); } catch (e) { await alert("WARN", `tick:${v.key}`, e.message); } } });
  await Promise.all(workers);
}
if (cmd === "tick" || cmd === "paper") await tick();
else if (cmd === "run") { for (;;) { const t0 = Date.now(); await tick().catch((e) => alert("FATAL", "tick", e.message)); await new Promise((r) => setTimeout(r, Math.max(0, PARAMS.TICK_SECS * 1000 - (Date.now() - t0)))); } }
else if (cmd === "status") { console.log({ dry: DRY, vaults: vaults().length, rpc: providers(), params: PARAMS }); }
else { console.error("usage: index.mjs paper | tick | run | status"); process.exit(2); }
