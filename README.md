# Cosign

**The open-source Qwilr & PandaDoc alternative for agencies, design studios, and consultants.**  
Ship architectural web proposals with client-selectable scope add-ons, tamper-evident SHA-256 e-signatures, and instant Stripe deposit checkout—self-hosted in 60 seconds with zero per-seat tax.

**Live Demo:** **[cosign.jeezlabs.io](https://cosign.jeezlabs.io)** · [Client Proposal (`/p/demo`)](https://cosign.jeezlabs.io/p/demo) · [Signed Receipt](https://cosign.jeezlabs.io/p/solstice-commerce-replatform/receipt) · [Agency Studio (`/dashboard`)](https://cosign.jeezlabs.io/dashboard)

![Cosign landing page and interactive proposal preview](./docs/cosign-landing-unslop.png)

![Cosign client proposal monograph](./docs/cosign-proposal-unslop.png)

---

## Why Cosign?

Qwilr ($35–$59/user/mo), PandaDoc ($49/user/mo), and Proposify ($49/user/mo) charge aggressive per-seat SaaS taxes just to send a proposal, let a client check an add-on box, sign, and pay a 50% deposit.

| Capability | Cosign (Self-Hosted) | Cosign Cloud Pro | Qwilr | PandaDoc | Proposify |
| --- | --- | --- | --- | --- | --- |
| **Pricing** | **$0 forever** (AGPL-3.0) | **$29/mo flat** (whole team) | $35–$59/seat/mo | $49/seat/mo | $49/seat/mo |
| **5-person agency / year** | **$0** | **$348/yr** | $2,100–$3,540/yr | $2,940/yr | $2,940/yr |
| **Interactive Web Proposals** | Included | Included | Included | Limited | Limited |
| **Selectable Add-ons & Bounded Quantities** | Integer-cent server math | Integer-cent server math | Yes | Yes | Partial |
| **E-Signature + SHA-256 Receipt Lock** | Included (immutable) | Included (immutable) | Included | Included | Included |
| **Instant Stripe Deposit Checkout** | 0% Cosign fee + Simulator | 0% Cosign fee | Business tier | Business tier | Business tier |
| **Self-Host (Docker / SQLite / Postgres)** | Yes | Managed | No | No | No |

---

## 1-Command Quickstart

### Local Development (Node 22 + Zero-Config SQLite)

```bash
git clone https://github.com/jh1nresh/cosign.git
cd cosign
npm install
npm run dev
```

Open **`http://localhost:3105`**:
- **`/`** — Editorial landing page with a live interactive mini-proposal & signature pad
- **`/p/demo`** — Full seeded client proposal (*Kestrel Labs*) ready to toggle add-ons, sign, and test deposit checkout
- **`/p/solstice-commerce-replatform/receipt`** — Live SHA-256 verified acceptance receipt (printable PDF)
- **`/dashboard`** — Agency studio dashboard with pipeline metrics, live view tracker & block editor (`/editor/[id]`)

### Docker Self-Host (1 Minute)

```bash
cp .env.example .env
docker compose up -d
```

Optional PostgreSQL service (uses [`db/schema.postgres.sql`](./db/schema.postgres.sql)):

```bash
docker compose --profile postgres up -d
```

---

## Architecture & Security Guarantees

1. **Integer-Cent Pricing Engine (`src/lib/pricing.ts`)**
   - Every unit price, line total, tax (basis points `0..10000`), and deposit (`0..100%`) is computed purely in integer cents with `BigInt` half-up rounding—zero floating-point drift.
   - Required items cannot be deselected; quantity adjustments are strictly validated against `[minQty, maxQty]`.
   - On acceptance (`POST /api/proposals/[slug]/accept`), the server authoritatively recomputes all totals from DB items and rejects client-tampered totals with `409 Conflict`.

2. **Tamper-Evident E-Signature & Immutability (`src/lib/crypto.ts`)**
   - Supports HTML5 `<canvas>` drawn PNG signatures (strictly validated PNG data URI + size cap) and styled typed signatures.
   - Seals a canonical lexicographically-sorted JSON payload (`cosign.acceptance.v1`) into a deterministic **SHA-256 receipt hash** alongside signer identity, IP, User-Agent, and UTC timestamp.
   - Once `signed` or `paid`, any mutation (`PATCH`), deletion (`DELETE`), or re-signing attempt is rejected with `409 Conflict`.

3. **Stripe Deposit Checkout + Idempotent Webhooks (`src/lib/stripe.ts`)**
   - When `STRIPE_SECRET_KEY` is configured, creates a real Stripe Checkout Session for the exact locked `receipt.depositCents`.
   - When `STRIPE_SECRET_KEY` is unset, boots with a persisted **Test-Mode Checkout Simulator** so you can verify the complete `Draft → Sent → Viewed → Signed → Deposit Paid` lifecycle locally.
   - `/api/webhooks/stripe` verifies `stripe-signature` HMAC-SHA256 using `crypto.timingSafeEqual` + 300s timestamp window and deduplicates event IDs inside a SQLite transaction (`processed_webhook_events`).

4. **Defense-in-Depth Hardening**
   - Strict URL sanitizer (`src/lib/sanitize.ts`) rejects `javascript:`, `data:`, `vbscript:`, and protocol-relative `//` URLs across all agency and content block links.
   - Optional `COSIGN_ADMIN_TOKEN` locks `/dashboard`, `/editor/[id]`, and all `/api/admin/*` endpoints behind constant-time Bearer token / HttpOnly HMAC session cookie verification.

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3105` | Canonical origin for Stripe return URLs & share links |
| `COSIGN_DB_PATH` | `./data/cosign.db` (`/tmp/cosign/cosign.db` on Vercel) | Embedded WAL SQLite database path |
| `DATABASE_URL` | *(empty)* | Optional PostgreSQL DSN (see `db/schema.postgres.sql`) |
| `COSIGN_ADMIN_TOKEN` | *(empty)* | Protects Studio UI & `/api/admin/*` (leave empty for local demo mode) |
| `STRIPE_SECRET_KEY` | *(empty)* | Stripe secret key (`sk_test_...` / `sk_live_...`); simulator runs if unset |
| `STRIPE_WEBHOOK_SECRET` | *(empty)* | Stripe webhook signing secret (`whsec_...`) for `/api/webhooks/stripe` |
| `COSIGN_LICENSE_KEY` | *(empty)* | Optional Cosign Cloud Pro / Enterprise license key (`ee/`) |

---

## Open-Core Commercial Model (`ee/`)

Core Cosign is licensed under **AGPL-3.0** ([`LICENSE`](./LICENSE)). Commercial Cloud Pro & Enterprise extensions live cleanly behind [`ee/`](./ee/README.md):

| Feature | Community (AGPL-3.0) | Cloud Pro ($29/mo flat) | Enterprise |
| --- | :---: | :---: | :---: |
| Unlimited proposals, seats, add-ons & e-sign | Yes | Yes | Yes |
| Stripe deposit checkout & SHA-256 receipts | Yes | Yes | Yes |
| Remove `Built with Cosign` client footer badge | — | Yes | Yes |
| Custom proposal domains (`proposals.agency.com`) | — | Yes | Yes |
| CRM sync webhooks (HubSpot, Attio, Pipedrive) | — | Yes | Yes |
| Tamper-evident Audit Certificate PDF export | — | Yes | Yes |
| Multi-signer countersignatures & team approvals | — | — | Yes |

---

## Development & Tests

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest unit, API, security & property/invariant suite
npm run build       # Production Next.js standalone build
```
