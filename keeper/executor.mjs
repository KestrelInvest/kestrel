// Builds + sends ONE rebalance_swap per leg through the Anchor program.
// Real mode needs the program IDL (program/target/idl/kestrel_vault.json) and a delegate key.
// Without either it runs DRY-RUN and logs exactly what it would send.
import fs from "node:fs"; import path from "node:path";
import { PublicKey, Keypair, ComputeBudgetProgram, Transaction, TransactionInstruction, sendAndConfirmRawTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { MINTS, USDC, PROGRAM_ID, JUPITER_V6, PARAMS } from "./config.mjs";
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const IDL_PATH = path.join(ROOT, "..", "program", "target", "idl", "kestrel_vault.json");
export const DRY = !fs.existsSync(IDL_PATH) || !process.env.DELEGATE_KEYPAIR_PATH;
let anchorMod = null, program = null, delegate = null;
async function load(conn) {
  if (program) return;
  anchorMod = await import("@coral-xyz/anchor");
  const idl = JSON.parse(fs.readFileSync(IDL_PATH, "utf8"));
  delegate = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(process.env.DELEGATE_KEYPAIR_PATH, "utf8"))));
  const provider = new anchorMod.AnchorProvider(conn, new anchorMod.Wallet(delegate), { commitment: "confirmed" });
  program = new anchorMod.Program(idl, provider);
}
const le16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
export function pdas(owner, portfolioId, portfolioVersion, wlVersion) {
  const pid = new PublicKey(PROGRAM_ID);
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), new PublicKey(owner).toBuffer()], pid);
  const [whitelist] = PublicKey.findProgramAddressSync([Buffer.from("whitelist"), le16(wlVersion)], pid);
  const [portfolioDef] = PublicKey.findProgramAddressSync([Buffer.from("portfolio"), Buffer.from([portfolioId]), le16(portfolioVersion)], pid);
  return { vault, whitelist, portfolioDef };
}
async function jupRoute(inputMint, outputMint, amount, vault) {
  const q = await (await fetch(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${PARAMS.SLIPPAGE_BPS}&onlyDirectRoutes=false`)).json();
  if (!q?.outAmount) throw new Error("no route: " + JSON.stringify(q).slice(0, 120));
  const si = await (await fetch("https://lite-api.jup.ag/swap/v1/swap-instructions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quoteResponse: q, userPublicKey: vault.toBase58(), useSharedAccounts: true, wrapAndUnwrapSol: false, dynamicComputeUnitLimit: true }) })).json();
  if (!si?.swapInstruction) throw new Error("no swap ix: " + JSON.stringify(si).slice(0, 120));
  return { quoteOut: Number(q.outAmount), swap: si.swapInstruction, luts: si.addressLookupTableAddresses || [] };
}
async function priorityFee(conn) {
  try { const f = await conn.getRecentPrioritizationFees(); const v = f.map((x) => x.prioritizationFee).sort((a, b) => a - b); const p75 = v[Math.floor(v.length * 0.75)] || 0; return Math.min(Math.max(p75, 10_000), 500_000); } catch { return 50_000; }
}
/** leg = {t, side, usd, units}; vaultInfo = {owner, portfolioId, portfolioVersion, wlVersion}; decimals map needed for amounts */
export async function executeLeg(conn, vaultInfo, leg, px, decimals) {
  const { vault, whitelist, portfolioDef } = pdas(vaultInfo.owner, vaultInfo.portfolioId, vaultInfo.portfolioVersion, vaultInfo.wlVersion);
  const src = leg.side === "SELL" ? leg.t : USDC, dst = leg.side === "SELL" ? USDC : leg.t;
  const srcMint = new PublicKey(MINTS[src]), dstMint = new PublicKey(MINTS[dst]);
  const amountIn = Math.floor((leg.side === "SELL" ? leg.units : leg.usd) * 10 ** decimals[src]);
  const route = await jupRoute(srcMint.toBase58(), dstMint.toBase58(), amountIn, vault);
  const minOut = Math.floor(route.quoteOut * (1 - PARAMS.SLIPPAGE_BPS / 1e4));
  const remaining = route.swap.accounts.map((a) => ({ pubkey: new PublicKey(a.pubkey), isSigner: a.pubkey === vault.toBase58() ? false : a.isSigner, isWritable: a.isWritable }));
  const summary = { vault: vault.toBase58(), leg, amountIn, minOut, quoteOut: route.quoteOut, swapProgram: JUPITER_V6, remainingAccounts: remaining.length, luts: route.luts.length };
  if (DRY) { console.log("[DRY-RUN] rebalance_swap", JSON.stringify(summary)); return { dry: true, ...summary }; }
  await load(conn);
  const ix = await program.methods.rebalanceSwap(new anchorMod.BN(amountIn), new anchorMod.BN(minOut), Buffer.from(route.swap.data, "base64"))
    .accounts({ vault, whitelist, portfolioDef, delegate: delegate.publicKey, sourceMint: srcMint, destMint: dstMint, sourceAta: getAssociatedTokenAddressSync(srcMint, vault, true), destAta: getAssociatedTokenAddressSync(dstMint, vault, true), swapProgram: new PublicKey(JUPITER_V6), tokenProgram: TOKEN_PROGRAM_ID })
    .remainingAccounts(remaining).instruction();
  for (let attempt = 1; attempt <= 3; attempt++) {
    const fee = await priorityFee(conn);
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: delegate.publicKey, blockhash, lastValidBlockHeight }).add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_200_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: fee }), ix);
    tx.sign(delegate); const raw = tx.serialize();
    try {
      const sig = await conn.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 0 });
      // rebroadcast every 4s until confirmed or expiry
      const t0 = Date.now();
      while (true) {
        const st = await conn.getSignatureStatuses([sig], { searchTransactionHistory: true });
        const s = st.value[0]; if (s?.err) throw new Error("tx failed: " + JSON.stringify(s.err));
        if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return { sig, ...summary };
        const h = await conn.getBlockHeight("confirmed"); if (h > lastValidBlockHeight) throw new Error("blockhash expired");
        await new Promise((r) => setTimeout(r, 4000)); await conn.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
        if (Date.now() - t0 > 90_000) throw new Error("confirm timeout");
      }
    } catch (e) { if (attempt === 3) throw e; console.warn(`leg retry ${attempt}: ${e.message}`); }
  }
}
