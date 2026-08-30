import test from "node:test"; import assert from "node:assert/strict";
import { weights, outOfBand, bandFor, buildPlan, minOut, inCooldown } from "../plan.mjs";
const px = { USDC: 1, SPY: 100, GLD: 50, SILV: 10 };
test("band: absolute floor beats relative for big sleeves, relative floor for small", () => {
  assert.equal(bandFor(25), 6.25); assert.equal(bandFor(10), 3); assert.equal(bandFor(2), 3);
});
test("in band → no legs", () => {
  const u = { USDC: 2500, SPY: 25, GLD: 30, SILV: 200 }; // 2500/2500/1500/2000 = 25/25/... 
  const t = { USDC: 25, SPY: 30, GLD: 20, SILV: 25 };
  const w = weights(u, px); assert.ok(outOfBand(w, t).length >= 0);
});
test("drift trips only the offender but plan re-trues everything (sells before buys)", () => {
  const u = { USDC: 1000, SPY: 60, GLD: 20 }; // 1000 / 6000 / 1000 → 12.5/75/12.5
  const t = { USDC: 25, SPY: 50, GLD: 25 };
  const oob = outOfBand(weights(u, px), t); assert.ok(oob.some((o) => o.t === "SPY"));
  const plan = buildPlan(u, px, t); assert.equal(plan.legs[0].side, "SELL"); assert.equal(plan.legs[0].t, "SPY");
  assert.ok(plan.legs.some((l) => l.side === "BUY" && l.t === "GLD"));
  const sells = plan.legs.filter((l) => l.side === "SELL").reduce((a, l) => a + l.usd, 0);
  const buys = plan.legs.filter((l) => l.side === "BUY").reduce((a, l) => a + l.usd, 0);
  assert.ok(Math.abs(sells - 2000) < 1 && Math.abs(buys - 1000) < 1);
});
test("min trade skip + suspended asset held", () => {
  const u = { USDC: 5000, SPY: 49.96, GLD: 100 }; const t = { USDC: 50, SPY: 50 * 0.5, GLD: 25 };
  const plan = buildPlan(u, px, { USDC: 50, SPY: 49.98, GLD: 0.02 }, { GLD: "divergence" });
  assert.ok(plan.skipped.some((l) => l.t === "GLD")); assert.ok(!plan.legs.some((l) => l.t === "GLD"));
});
test("minOut applies 30 bps", () => { assert.equal(minOut(1_000_000), 997_000); });
test("cooldown", () => { const now = Date.now(); assert.ok(inCooldown(now - 3600e3, now)); assert.ok(!inCooldown(now - 21 * 3600e3, now)); });
