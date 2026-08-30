# Kestrel — advisor engine & specification

Engineering spec for the Kestrel MVP: a non-custodial Solana robo-advisor over
tokenized U.S. equities, ETFs, Treasuries, and precious metals. This repo is the
single source of truth for what we build first, in what order, and which
invariants are non-negotiable.

**Status:** in development. Nothing here is deployed for public use. The public
story lives at kestrelinvest.xyz; this repo is the buildable version of those
claims. The on-chain program lives in its own repo: **VANE — Vault Autonomy
Engine** (`KestrelInvest/vane`).

| Repo | Contents |
|---|---|
| `KestrelInvest/kestrel` (this) | Specification docs, universe screening data, paper engine (`engine/`), keeper agent (`keeper/`) |
| `KestrelInvest/vane` | The on-chain vault program (Anchor) + its tests and threat model |
| `KestrelInvest/kestrelinvest.github.io` | The website |

| Doc | What it pins down |
|---|---|
| [00 · Overview](docs/00-overview.md) | Goals, non-goals, the one law of the system |
| [01 · Universe & screening](docs/01-universe-screening.md) | What may enter a portfolio, verification gates, substitution ladder |
| [02 · Portfolio math](docs/02-portfolio-math.md) | Targets, drift bands, rebalance algorithm, trade sizing |
| [03 · On-chain program](docs/03-onchain-program.md) | Accounts, instructions, invariants I-1…I-9 |
| [04 · Keeper agent](docs/04-keeper-agent.md) | The off-chain engine: monitoring, quoting, execution |
| [05 · Threat model](docs/05-threat-model.md) | T-1…T-12 with mitigations mapped to invariants |
| [06 · Milestones](docs/06-milestones.md) | M0 paper-sim → M1 devnet → M2 guarded mainnet pilot → M3 fees/token |
| [07 · Open questions](docs/07-open-questions.md) | Decisions still owed, with owners and defaults |

**The one law:** the Kestrel agent can *reshape* a user's portfolio between
whitelisted assets inside the user's own vault. It can never move value out.
Every design decision defers to this.
