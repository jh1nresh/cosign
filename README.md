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

Optional PostgreSQL profile (`db/schema.postgres.sql`): `docker compose --profile postgres up -d`

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3105` | Canonical origin for Stripe return URLs & share links |
| `COSIGN_DB_PATH` | `./data/cosign.db` (`/tmp/cosign/cosign.db` on Vercel) | Embedded WAL SQLite database path |
| `DATABASE_URL` | *(empty)* | Optional PostgreSQL DSN (`db/schema.postgres.sql`) |
| `COSIGN_ADMIN_TOKEN` | *(empty)* | Protects Studio UI & `/api/admin/*` (empty = local demo mode) |
| `STRIPE_SECRET_KEY` | *(empty)* | Stripe secret key; local Test-Mode Simulator runs when unset |
| `STRIPE_WEBHOOK_SECRET` | *(empty)* | Stripe webhook signing secret for `/api/webhooks/stripe` |
| `COSIGN_LICENSE_KEY` | *(empty)* | Optional Cosign Cloud Pro / Enterprise license key (`ee/`) |

---

## Open-Core Commercial Model (`ee/`)

Core Cosign is licensed under **AGPL-3.0** ([`LICENSE`](./LICENSE)). Commercial Cloud Pro & Enterprise extensions live behind [`ee/`](./ee/README.md):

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

## Verification & Benchmarks

```bash
npm run typecheck
npm test
npx tsx scripts/bench.mjs
npm run build
```
