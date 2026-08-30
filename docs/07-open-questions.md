# 07 · Open questions (owner: operator unless noted)

| # | Question | Default if undecided |
|---|---|---|
| Q-1 | Verify each ticker's actual Solana mint + live Jupiter routability (esp. SPCX, MSTR, BRK.B, SCHD, SILV depth) — engineering task, M0 | substitution ladder covers gaps; portfolio v2 published if a name can't clear S-2..S-4 |
| Q-2 | Metals split 60/40 GLD/SILV — confirm or adjust | 60/40 |
| Q-3 | Keeper identity: one global delegate key vs per-vault derived | one global key in KMS (simpler; I-7 bounds blast radius) |
| Q-4 | Epoch cap value for I-7 | 4× vault NAV per 24 h (full re-true-up + retries headroom) |
| Q-5 | USDC vs USDC+SOL dust handling for fees | vault holds ~0.01 SOL rent/fee buffer funded at open_vault |
| Q-6 | Pilot cohort size for M2 | 25 wallets |
| Q-7 | External reviewer for the M2 audit | select during M1 |
