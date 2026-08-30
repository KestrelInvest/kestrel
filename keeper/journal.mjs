import fs from "node:fs"; import path from "node:path"; import { STATE_DIR } from "./config.mjs";
fs.mkdirSync(STATE_DIR, { recursive: true });
const J = path.join(STATE_DIR, "journal.jsonl"), V = path.join(STATE_DIR, "vaults.json");
export function append(entry) { fs.appendFileSync(J, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n"); }
export function vaults() { return fs.existsSync(V) ? JSON.parse(fs.readFileSync(V, "utf8")) : []; }
export function saveVaults(list) { fs.writeFileSync(V, JSON.stringify(list, null, 1)); }
export function lastRebalance(vaultKey) {
  if (!fs.existsSync(J)) return 0; let t = 0;
  for (const line of fs.readFileSync(J, "utf8").split("\n")) { if (!line) continue; const e = JSON.parse(line); if (e.vault === vaultKey && e.event === "REBALANCE") t = Date.parse(e.at); }
  return t;
}
