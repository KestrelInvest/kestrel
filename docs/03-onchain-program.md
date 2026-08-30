# 03 · On-chain program (Anchor)

One program, three account types, five instructions. Smallest possible surface;
every privilege the delegate has is enumerated, everything else is denied.

## Accounts
### `Vault` (PDA: ["vault", owner_pubkey])
| Field | Type | Notes |
|---|---|---|
| owner | Pubkey | the user; only signer who can withdraw or reconfigure |
| portfolio_id | u8 | 0=Roost 1=Perch 2=Soar 3=Apex |
| portfolio_version | u16 | pins the definition the vault follows |
| delegate | Pubkey | the keeper identity allowed to call rebalance_swap |
| paused | bool | user-settable kill switch for the delegate (withdraw unaffected) |
| last_rebalance_ts | i64 | cooldown enforcement (on-chain) |
| epoch_traded_usd | u64 | rolling notional counter for I-7 |
| bump | u8 | |

All asset token accounts are **ATAs owned by the Vault PDA**.

### `PortfolioDef` (PDA: ["portfolio", id, version]) — admin-published, immutable once active
Weights (bps per mint), mint list, metals split. New version = new account;
existing vaults upgrade only via user-signed `set_portfolio`.

### `Whitelist` (PDA: ["whitelist", version]) — immutable once active
The full set of permitted mints + the permitted swap-program id (Jupiter v6)
+ per-epoch notional cap.

## Instructions
| Ix | Signer | What it may do |
|---|---|---|
| `open_vault(portfolio_id)` | user | create Vault + ATAs; set delegate to the published keeper key |
| `deposit(amount)` | user | transfer USDC user→vault ATA |
| `rebalance_swap(route, min_out)` | **delegate** | ONE swap leg via the whitelisted swap program; see checks below |
| `withdraw_all()` / `withdraw(mint, amt)` | user | transfer any vault holdings→user ATAs; never gated by delegate/pause/cooldown |
| `set_portfolio(id, version)` / `set_paused(bool)` / `set_delegate(pk)` | user | reconfigure |

### `rebalance_swap` on-chain checks (the heart of the system)
1. signer == vault.delegate and !vault.paused
2. source token account: owned by vault PDA, mint ∈ Whitelist
3. **destination token account: owned by vault PDA**, mint ∈ Whitelist
4. swap CPI target == Whitelist.swap_program (Jupiter v6 id) — no arbitrary CPI
5. `min_out` respected: post-balance delta of destination ≥ min_out (checked
   after CPI returns, not trusted from the router)
6. source delta ≤ the amount authorized in this ix (no draining via route tricks)
7. cooldown: `now − last_rebalance_ts ≥ COOLDOWN` for the first leg of a plan;
   subsequent legs within a 15-min window share the stamp
8. `epoch_traded_usd + leg_notional ≤ Whitelist.epoch_cap` (I-7)

## Invariants (audit checklist — each maps to threat T-n in 05)
- **I-1** No instruction transfers value to any account not owned by the vault
  PDA or the vault owner. (Delegate has zero paths to third-party accounts.)
- **I-2** `withdraw*` requires the owner signature and cannot be blocked by
  delegate state (pause blocks the *delegate*, never the owner).
- **I-3** Delegate's only instruction is `rebalance_swap`; both endpoints of
  every swap are vault-owned ATAs of whitelisted mints.
- **I-4** No admin key can move user funds. Admin publishes PortfolioDef /
  Whitelist versions; adoption is user-signed.
- **I-5** min_out is enforced by post-CPI balance check on the vault's own ATA.
- **I-6** CPI allowlist is exactly one program id per Whitelist version.
- **I-7** Per-epoch traded notional per vault is capped on-chain (limits the
  damage of a compromised keeper to fee/slippage grinding, bounded).
- **I-8** Whitelist and PortfolioDef are append-only (new versions), never
  mutated in place.
- **I-9** Program upgrade authority: multisig + timelock from M2 onward;
  documented on the site when live.
