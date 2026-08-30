# 05 · Threat model

| # | Threat | Mitigation |
|---|---|---|
| T-1 | Keeper key compromised → attacker drains vaults | I-1/I-3: only vault-internal swaps possible; I-7 epoch cap bounds grinding; user pause (I-2 unaffected) |
| T-2 | Keeper griefs via bad swaps (max slippage every leg) | I-5 min_out on-chain; I-7 cap; journal makes grinding visible |
| T-3 | Malicious/compromised route (fake pool, sandwich) | I-6 single CPI allowlist; min_out enforced post-CPI on vault ATA; 30 bps budget |
| T-4 | Admin rug (weights → 100% attacker-token) | I-4/I-8: defs are versioned, user-signed adoption; whitelist admission is manual + published |
| T-5 | Depeg / issuer failure of a tokenized asset | S-5 divergence suspension; substitution ladder holds rather than force-sells; issuer allowlist review |
| T-6 | Oracle/price manipulation triggers needless rebalance | two-source marking; band hysteresis + cooldown; reference-size quotes (not spot ticks) |
| T-7 | User funds stuck (keeper dead) | withdraw path never touches keeper (I-2); withdraw-all sells via user-signed ixs |
| T-8 | Stale RPC data → wrong drift computation | freshness by content; slot-advance health; skip-on-stale |
| T-9 | Token-2022 transfer-hook / fee-on-transfer surprises | S-6 hygiene gate; post-balance deltas (I-5) catch hidden fees |
| T-10 | Program upgrade authority abuse | I-9 multisig+timelock from M2; publish authority |
| T-11 | Frontend compromise → user signs malicious tx | tx simulation preview in-app; program constraints still bound damage (I-1: no third-party destinations exist to sign toward) |
| T-12 | Concurrency: user withdraws mid-plan | legs are single-swap atomic; post-leg recompute; withdraw always wins (I-2), plan aborts on account mismatch |

**Audit posture:** before any real-funds mainnet exposure (M2), the program
gets an external review focused on I-1…I-9, plus an internal adversarial pass
attempting each T above. The pilot runs under per-vault caps until then.
