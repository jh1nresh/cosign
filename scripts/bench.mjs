#!/usr/bin/env node
/**
 * Cosign hot-path benchmark (500 proposals, 5,000 view events, 500 webhooks).
 * Run with: npx tsx scripts/bench.mjs
 */
import fs from "fs";
import os from "os";
import path from "path";
import { performance } from "perf_hooks";
import { getDb, resetDbConnectionForTests } from "../src/lib/db.ts";
import {
  getDashboardMetrics,
  getProposalBySlug,
  processStripeWebhookEvent,
  recordProposalView,
} from "../src/lib/store.ts";
import { calculateProposalTotals } from "../src/lib/pricing.ts";
import { buildCanonicalReceipt, verifyReceiptIntegrity } from "../src/lib/crypto.ts";

const PROPOSALS_COUNT = 500;
const VIEWS_COUNT = 5_000;
const WEBHOOKS_COUNT = 500;

function seedBenchDataset() {
  const db = getDb();
  const now = Date.now();
  const validFuture = new Date(now + 30 * 86_400_000).toISOString().slice(0, 10);
  const statuses = ["draft", "sent", "viewed", "signed", "paid"];
  const accents = ["veridian", "obsidian", "terracotta", "cobalt", "espresso"];
  const agents = [
    "Safari 18 · macOS",
    "Chrome 131 · macOS",
    "Arc · macOS",
    "Firefox 133 · Linux",
    "Mobile Safari · iOS",
  ];

  const blocks = [
    {
      id: "b1",
      type: "summary",
      eyebrow: "01 / EXECUTIVE SUMMARY",
      heading: "Architecture & Delivery Scope",
      body: "Focused eight-week engineering and editorial design engagement with weekly reviews and zero handoff drift.",
    },
    {
      id: "b2",
      type: "deliverables",
      eyebrow: "02 / DELIVERABLES",
      heading: "Production Artifacts",
      body: "Delivered in clean repositories with full IP transfer.",
      bullets: [
        "Brand positioning & typography tokens",
        "Interactive Next.js storefront & CMS",
        "Automated test & performance suite",
      ],
    },
    {
      id: "b3",
      type: "terms",
      eyebrow: "03 / TERMS",
      heading: "Milestone Billing",
      body: "50% deposit due upon acceptance, 50% upon production launch.",
    },
  ];

  const makeItems = (idx) => [
    {
      id: "core",
      name: "Core Architecture & Build",
      description: "Primary design & engineering scope",
      unitPriceCents: 900_000 + (idx % 12) * 50_000,
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "addon_film",
      name: "Launch Motion Reel",
      description: "60s product narrative",
      unitPriceCents: 280_000,
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: idx % 2 === 0,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "addon_retainer",
      name: "Monthly Reliability Retainer",
      description: "Ongoing engineering advisory",
      unitPriceCents: 350_000,
      billingCycle: "monthly",
      isOptional: true,
      selectedByDefault: idx % 3 === 0,
      quantity: 1,
      minQty: 1,
      maxQty: 3,
      allowQuantityChange: true,
    },
  ];

  const insertProposal = db.prepare(`
    INSERT INTO proposals (
      id, slug, title, subtitle, agency_name, agency_email, agency_website,
      client_name, client_company, client_email, cover_accent, currency,
      tax_bps, deposit_percent, valid_until, status, blocks_json, pricing_items_json,
      view_count, last_viewed_at, created_at, updated_at
    ) VALUES (
      @id, @slug, @title, @subtitle, @agency_name, @agency_email, @agency_website,
      @client_name, @client_company, @client_email, @cover_accent, @currency,
      @tax_bps, @deposit_percent, @valid_until, @status, @blocks_json, @pricing_items_json,
      @view_count, @last_viewed_at, @created_at, @updated_at
    )
  `);

  const insertReceipt = db.prepare(`
    INSERT INTO acceptance_receipts (
      id, proposal_id, proposal_slug, proposal_title, currency,
      signer_name, signer_email, signer_title, signer_company,
      signature_type, signature_data, signature_sha256,
      selected_items_json, one_time_subtotal_cents, monthly_subtotal_cents,
      subtotal_cents, tax_bps, tax_cents, total_cents, deposit_percent,
      deposit_cents, balance_due_later_cents, accepted_at, ip_address,
      user_agent, canonical_payload, receipt_hash,
      paid_at, payment_provider, payment_reference, paid_amount_cents
    ) VALUES (
      @id, @proposal_id, @proposal_slug, @proposal_title, @currency,
      @signer_name, @signer_email, @signer_title, @signer_company,
      @signature_type, @signature_data, @signature_sha256,
      @selected_items_json, @one_time_subtotal_cents, @monthly_subtotal_cents,
      @subtotal_cents, @tax_bps, @tax_cents, @total_cents, @deposit_percent,
      @deposit_cents, @balance_due_later_cents, @accepted_at, @ip_address,
      @user_agent, @canonical_payload, @receipt_hash,
      @paid_at, @payment_provider, @payment_reference, @paid_amount_cents
    )
  `);

  const insertView = db.prepare(`
    INSERT INTO proposal_views (id, proposal_id, viewed_at, viewer_agent, viewer_ip_hash)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertWebhook = db.prepare(`
    INSERT INTO processed_webhook_events (event_id, event_type, provider, processed_at, payload_hash)
    VALUES (?, ?, ?, ?, ?)
  `);

  const signedProposalIds = [];
  const blocksJson = JSON.stringify(blocks);

  const tx = db.transaction(() => {
    for (let i = 0; i < PROPOSALS_COUNT; i++) {
      const id = `prop_bench_${String(i).padStart(4, "0")}`;
      const slug = `bench-proposal-${i}`;
      const status = statuses[i % statuses.length];
      const taxBps = i % 3 === 0 ? 825 : 0;
      const items = makeItems(i);
      const createdAt = new Date(now - (PROPOSALS_COUNT - i) * 3600_000).toISOString();
      const updatedAt = new Date(now - (PROPOSALS_COUNT - i) * 1800_000).toISOString();

      insertProposal.run({
        id,
        slug,
        title: `Platform Modernization #${i}`,
        subtitle: `Prepared for Client ${i}`,
        agency_name: "Studio North",
        agency_email: "partners@studionorth.co",
        agency_website: "https://studionorth.co",
        client_name: `Client Contact ${i}`,
        client_company: `Company ${i} Labs`,
        client_email: `contact${i}@company.example`,
        cover_accent: accents[i % accents.length],
        currency: "USD",
        tax_bps: taxBps,
        deposit_percent: 50,
        valid_until: validFuture,
        status,
        blocks_json: blocksJson,
        pricing_items_json: JSON.stringify(items),
        view_count: 10,
        last_viewed_at: updatedAt,
        created_at: createdAt,
        updated_at: updatedAt,
      });

      if (status === "signed" || status === "paid") {
        const pricing = calculateProposalTotals(items, undefined, taxBps, 50, "USD");
        const acceptedAt = updatedAt;
        const crypto = buildCanonicalReceipt({
          proposalId: id,
          proposalSlug: slug,
          proposalTitle: `Platform Modernization #${i}`,
          pricing,
          signerName: `Client Contact ${i}`,
          signerEmail: `contact${i}@company.example`,
          signerTitle: "VP Engineering",
          signerCompany: `Company ${i} Labs`,
          signatureType: "typed",
          signatureData: `Client Contact ${i}`,
          acceptedAt,
          ipAddress: "198.51.100.10",
          userAgent: "BenchAgent/1.0",
        });

        insertReceipt.run({
          id: `rcpt_bench_${i}`,
          proposal_id: id,
          proposal_slug: slug,
          proposal_title: `Platform Modernization #${i}`,
          currency: "USD",
          signer_name: `Client Contact ${i}`,
          signer_email: `contact${i}@company.example`,
          signer_title: "VP Engineering",
          signer_company: `Company ${i} Labs`,
          signature_type: "typed",
          signature_data: `Client Contact ${i}`,
          signature_sha256: crypto.signatureSha256,
          selected_items_json: JSON.stringify(pricing.selectedItems),
          one_time_subtotal_cents: pricing.oneTimeSubtotalCents,
          monthly_subtotal_cents: pricing.monthlySubtotalCents,
          subtotal_cents: pricing.subtotalCents,
          tax_bps: pricing.taxBps,
          tax_cents: pricing.taxCents,
          total_cents: pricing.totalCents,
          deposit_percent: pricing.depositPercent,
          deposit_cents: pricing.depositCents,
          balance_due_later_cents: pricing.balanceDueLaterCents,
          accepted_at: acceptedAt,
          ip_address: "198.51.100.10",
          user_agent: "BenchAgent/1.0",
          canonical_payload: crypto.canonicalPayload,
          receipt_hash: crypto.receiptHash,
          paid_at: status === "paid" ? updatedAt : null,
          payment_provider: status === "paid" ? "stripe" : null,
          payment_reference: status === "paid" ? `pi_bench_${i}` : null,
          paid_amount_cents: status === "paid" ? pricing.depositCents : null,
        });

        if (status === "signed") {
          signedProposalIds.push({ id, slug, depositCents: pricing.depositCents });
        }
      }
    }

    for (let v = 0; v < VIEWS_COUNT; v++) {
      const pIdx = v % PROPOSALS_COUNT;
      const viewedAt = new Date(now - (VIEWS_COUNT - v) * 60_000).toISOString();
      insertView.run(
        `view_bench_${v}`,
        `prop_bench_${String(pIdx).padStart(4, "0")}`,
        viewedAt,
        agents[v % agents.length],
        `ip_${String(v % 97).padStart(8, "0")}`
      );
    }

    for (let w = 0; w < WEBHOOKS_COUNT; w++) {
      insertWebhook.run(
        `evt_bench_seed_${w}`,
        "checkout.session.completed",
        "stripe",
        new Date(now - w * 1000).toISOString(),
        "0".repeat(64)
      );
    }
  });

  tx();
  return { signedProposalIds, sampleItems: makeItems(0) };
}

function bench(name, iterations, fn) {
  // Warmup
  const warmup = Math.min(10, Math.max(2, Math.floor(iterations / 10)));
  for (let i = 0; i < warmup; i++) fn(i);

  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn(i);
  const totalMs = performance.now() - start;
  const msPerOp = totalMs / iterations;
  const opsPerSec = (iterations / totalMs) * 1000;
  return { name, iterations, totalMs, msPerOp, opsPerSec };
}

function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cosign-bench-"));
  process.env.COSIGN_DB_PATH = path.join(tmpDir, "bench.db");
  process.env.COSIGN_SKIP_SEED = "1";
  resetDbConnectionForTests();

  try {
    const seedStart = performance.now();
    const { signedProposalIds, sampleItems } = seedBenchDataset();
    const seedMs = performance.now() - seedStart;

    const results = [];

    // 1. Agency Studio dashboard overview aggregation
    results.push(
      bench("dashboard_overview_metrics", 100, () => {
        const m = getDashboardMetrics();
        if (m.totalProposals !== PROPOSALS_COUNT) throw new Error("unexpected proposal count");
      })
    );

    // 2a. Public proposal load + receipt verification (paid proposal)
    results.push(
      bench("public_proposal_load_paid", 1000, () => {
        const p = getProposalBySlug("bench-proposal-4");
        if (!p || !p.receipt) throw new Error("missing paid proposal");
        const v = verifyReceiptIntegrity(p.receipt);
        if (!v.valid) throw new Error("invalid receipt");
      })
    );

    // 2b. Public proposal view event recording
    results.push(
      bench("public_proposal_record_view", 500, (i) => {
        recordProposalView(`bench-proposal-${(i % 50) * 5 + 1}`, {
          userAgent: "Chrome 131 · macOS",
          ipAddress: `203.0.113.${i % 250}`,
        });
      })
    );

    // 3. Pricing/tax/deposit BigInt math + SHA-256 receipt canonicalization
    results.push(
      bench("pricing_and_sha256_receipt", 2000, () => {
        const pricing = calculateProposalTotals(sampleItems, undefined, 825, 50, "USD");
        buildCanonicalReceipt({
          proposalId: "prop_bench_0000",
          proposalSlug: "bench-proposal-0",
          proposalTitle: "Platform Modernization #0",
          pricing,
          signerName: "Elena Vance",
          signerEmail: "elena@kestrellabs.io",
          signerTitle: "VP Marketing",
          signerCompany: "Kestrel Labs",
          signatureType: "typed",
          signatureData: "Elena Vance",
          acceptedAt: "2026-12-04T12:00:00.000Z",
          ipAddress: "198.51.100.42",
          userAgent: "BenchAgent/1.0",
        });
      })
    );

    // 4a. Stripe webhook replay idempotency dedupe (already-processed event)
    const replayEvt = {
      id: "evt_bench_seed_42",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_replay_42",
          payment_intent: "pi_replay_42",
          amount_total: 500_000,
          currency: "usd",
          metadata: { proposalId: "prop_bench_0004" },
        },
      },
    };
    results.push(
      bench("stripe_webhook_replay_dedupe", 1000, () => {
        const res = processStripeWebhookEvent(replayEvt, "stripe");
        if (!res.duplicate) throw new Error("expected duplicate");
      })
    );

    // 4b. Stripe webhook fresh ingestion (new checkout.session.completed events)
    let wCursor = 0;
    results.push(
      bench("stripe_webhook_fresh_ingest", Math.min(80, signedProposalIds.length - 10), () => {
        const target = signedProposalIds[wCursor++];
        if (!target) return;
        const res = processStripeWebhookEvent(
          {
            id: `evt_bench_live_${wCursor}`,
            type: "checkout.session.completed",
            data: {
              object: {
                id: `cs_live_${wCursor}`,
                payment_intent: `pi_live_${wCursor}`,
                amount_total: target.depositCents,
                currency: "usd",
                metadata: { proposalId: target.id },
              },
            },
          },
          "stripe"
        );
        if (!res.processed || res.duplicate) throw new Error("expected fresh ingest");
      })
    );

    console.log(
      `\nCosign Benchmark (${PROPOSALS_COUNT} proposals, ${VIEWS_COUNT} views, ${WEBHOOKS_COUNT} webhooks | seed ${seedMs.toFixed(1)} ms)\n`
    );
    console.log(
      `${"Benchmark".padEnd(32)} | ${"Iters".padStart(6)} | ${"ms/op".padStart(10)} | ${"ops/sec".padStart(12)}`
    );
    console.log("-".repeat(70));
    for (const r of results) {
      console.log(
        `${r.name.padEnd(32)} | ${String(r.iterations).padStart(6)} | ${r.msPerOp.toFixed(4).padStart(10)} | ${Math.round(r.opsPerSec).toLocaleString("en-US").padStart(12)}`
      );
    }
    console.log("");
  } finally {
    resetDbConnectionForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
