// RPC failover: health = slot ADVANCING across two polls, never HTTP 200.
import { Connection } from "@solana/web3.js";
import { RPC_URLS } from "./config.mjs";
const state = RPC_URLS.map((url) => ({ url, conn: new Connection(url, "confirmed"), stuck: 0, lastSlot: 0, demoted: false }));
export async function healthy() {
  for (const s of state) {
    try {
      const a = await s.conn.getSlot("processed"); await new Promise((r) => setTimeout(r, 400)); const b = await s.conn.getSlot("processed");
      if (b > a && b > s.lastSlot) { s.stuck = 0; s.lastSlot = b; if (s.demoted) { s.demoted = false; } return s.conn; }
      s.stuck++; if (s.stuck >= 3) s.demoted = true;
    } catch { s.stuck++; if (s.stuck >= 3) s.demoted = true; }
  }
  throw new Error("no healthy RPC (slot not advancing on any provider)");
}
export const providers = () => state.map((s) => ({ url: s.url, stuck: s.stuck, demoted: s.demoted, lastSlot: s.lastSlot }));
