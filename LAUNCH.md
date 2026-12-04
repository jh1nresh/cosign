# Cosign Launch Playbook (`LAUNCH.md`)

Ready-to-publish launch copy for X (Twitter), Hacker News (Show HN), and Reddit (`r/selfhosted`).

---

## 1. X / Twitter Launch Thread

**Tweet 1 (Hook)**
Stop paying $49–$59/seat/mo for Qwilr & PandaDoc just to send interactive proposals.

We built **Cosign** — an open-source (AGPL-3.0) web proposal, e-signature, and Stripe deposit engine you can self-host in 60 seconds.

Try the interactive pricing + signature pad live ↓
Live demo: https://cosign.jeezlabs.io
GitHub: https://github.com/jh1nresh/cosign

**Tweet 2 (The Problem)**
Every agency hits the same wall:
- PDFs can't do selectable scope add-ons or live deposit math
- Qwilr ($59/seat) & PandaDoc ($49/seat) cost a 5-person studio ~$3,000/yr
- Closing a deal still means bouncing clients across 3 tools: proposal → DocuSign → Stripe invoice

**Tweet 3 (How Cosign Solves It)**
In Cosign, one clean link closes the deal end-to-end:
1. Editorial web proposal blocks (Executive Summary, Deliverables, Timeline, Terms)
2. Client toggles optional add-ons & adjusts bounded quantities live
3. Draws or types their signature on an HTML5 canvas
4. Pays the 50% Stripe deposit immediately on the next click

**Tweet 4 (Engineering Craft — Not a Toy)**
We engineered the boring money & legal parts properly:
- Pure integer-cent pricing & BigInt basis-point tax/deposit math (zero float drift)
- Server recomputes every line item & rejects tampered client totals (409)
- Canonical SHA-256 acceptance receipt locks the proposal against post-sign edits
- HMAC-SHA256 Stripe webhook verification + transactional event-ID idempotency

**Tweet 5 (Zero-Config Local Boot + Open Core)**
Boots instantly on Node 22 + WAL SQLite with 4 realistic seeded proposals (`sent`, `viewed`, `signed`, `paid`) AND a built-in Stripe Test-Mode Simulator so you can test the full lifecycle without API keys.

Self-host free forever (AGPL-3.0).
Need custom domains, CRM webhooks & badge removal? Flat $29/mo Cloud Pro — zero per-seat tax.

```
docker compose up -d
```

Live demo: https://cosign.jeezlabs.io
Star & try it here: https://github.com/jh1nresh/cosign

---

## 2. Show HN Post

**Title:**
Show HN: Cosign – Open-source Qwilr/PandaDoc alternative with interactive pricing, e-sign, and Stripe deposits

**Body:**
Hi HN,

I built Cosign, an open-source (AGPL-3.0) interactive web proposal tool for agencies, design studios, and independent consultants.

If you run a small studio, tools like Qwilr ($35–$59/seat/mo) and PandaDoc ($49/seat/mo) add up quickly—mostly to render a clean web page where a client can check optional scope add-ons, sign, and pay a 50% kickoff deposit.

Key technical details:
- **Stack:** Next.js App Router, TypeScript, Tailwind CSS, embedded WAL SQLite (`better-sqlite3`) for instant zero-config boot, plus a matching PostgreSQL schema (`db/schema.postgres.sql`) and Docker Compose setup.
- **Deterministic Integer-Cent Pricing:** All unit prices, optional add-on toggles, bounded quantity steppers, basis-point tax rates, and deposit percentages are calculated in integer cents (`BigInt` half-up rounding). During acceptance, the server authoritatively recomputes totals from DB items and rejects any client-tampered total with HTTP 409.
- **Tamper-Evident E-Signatures:** Clients draw on an HTML5 `<canvas>` (strict PNG data URI validation + byte cap) or type a signature. Acceptance generates a canonical sorted-JSON payload (`cosign.acceptance.v1`) sealed with SHA-256 alongside IP, User-Agent, and UTC timestamp, and permanently locks the proposal against post-signature edits or re-signing.
- **Stripe Deposit Checkout + Local Simulator:** Creates real Stripe Checkout Sessions for the exact locked deposit cents when `STRIPE_SECRET_KEY` is configured, and falls back to a persisted Test-Mode Simulator when unconfigured so anyone can test `Draft → Sent → Viewed → Signed → Deposit Paid` locally. `/api/webhooks/stripe` verifies `stripe-signature` HMAC-SHA256 with `timingSafeEqual` and deduplicates event IDs transactionally.

Live demo: https://cosign.jeezlabs.io (try `/p/demo` for an interactive client proposal)
Repo: https://github.com/jh1nresh/cosign

Would love feedback on the receipt format, self-hosting DX, and what CRM/accounting integrations agencies actually need first.

---

## 3. Reddit `r/selfhosted` Post

**Title:**
Cosign — Open-source self-hosted alternative to Qwilr & PandaDoc (interactive web proposals, e-signatures, Stripe deposits)

**Body:**
Hey r/selfhosted!

I built **Cosign**, a self-hostable interactive web proposal & deposit app for freelancers, studios, and agencies who are tired of paying $49–$59/seat/month for Qwilr or PandaDoc.

**What it does out of the box:**
- **Interactive Client Proposals (`/p/[slug]`):** Block-based web proposals with client-selectable optional add-ons, bounded quantity steppers, recurring vs one-time line items, and automatic tax/deposit math.
- **Built-in E-Signatures + Printable SHA-256 Receipts (`/p/[slug]/receipt`):** Clients draw or type their signature, locking the accepted scope into a tamper-evident SHA-256 certificate so nothing can be altered after signing.
- **Stripe Deposit Checkout (with Local Test Simulator):** Collect a 50% (or custom %) deposit right after signing. Includes real HMAC-verified, idempotent Stripe webhooks plus a local simulator if you want to try the whole flow before adding Stripe keys.
- **Agency Studio Dashboard (`/dashboard` & `/editor/[id]`):** Pipeline metrics, live client view tracking, and a full block/pricing editor.

**Self-hosting:**
- Single `docker compose up -d` on port `3105`
- Zero-config embedded WAL SQLite by default (volume-persisted), plus an optional PostgreSQL Compose profile (`--profile postgres`)
- Protect your admin studio with `COSIGN_ADMIN_TOKEN`
- Licensed under **AGPL-3.0**

Live demo: https://cosign.jeezlabs.io
GitHub: https://github.com/jh1nresh/cosign

Happy to answer any questions or take feature requests!
