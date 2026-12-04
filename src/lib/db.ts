import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { calculateProposalTotals } from "./pricing";
import { buildCanonicalReceipt } from "./crypto";
import { ContentBlock, PricingItem } from "./types";

let cachedDb: Database.Database | null = null;
let cachedDbPath: string | null = null;

export function getDbPath(): string {
  const explicitPath = process.env.COSIGN_DB_PATH?.trim();
  if (explicitPath) {
    return path.resolve(explicitPath);
  }
  if (process.env.VERCEL) {
    return path.join("/tmp", "cosign", "cosign.db");
  }
  return path.join(process.cwd(), "data", "cosign.db");
}

export function resetDbConnectionForTests(): void {
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore close errors during test teardown
    }
    cachedDb = null;
    cachedDbPath = null;
  }
}

export function getDb(): Database.Database {
  const targetPath = getDbPath();
  if (cachedDb && cachedDbPath === targetPath) {
    return cachedDb;
  }
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // ignore
    }
  }

  if (targetPath !== ":memory:") {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new Database(targetPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  migrateSchema(db);
  if (process.env.COSIGN_SKIP_SEED !== "1") {
    seedInitialDataIfEmpty(db);
  }

  cachedDb = db;
  cachedDbPath = targetPath;
  return db;
}

function migrateSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      agency_name TEXT NOT NULL,
      agency_email TEXT NOT NULL DEFAULT '',
      agency_website TEXT NOT NULL DEFAULT '',
      client_name TEXT NOT NULL,
      client_company TEXT NOT NULL,
      client_email TEXT NOT NULL DEFAULT '',
      cover_accent TEXT NOT NULL DEFAULT 'veridian',
      currency TEXT NOT NULL DEFAULT 'USD',
      tax_bps INTEGER NOT NULL DEFAULT 0 CHECK (tax_bps >= 0 AND tax_bps <= 10000),
      deposit_percent INTEGER NOT NULL DEFAULT 50 CHECK (deposit_percent >= 0 AND deposit_percent <= 100),
      valid_until TEXT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','viewed','signed','paid')),
      blocks_json TEXT NOT NULL,
      pricing_items_json TEXT NOT NULL,
      view_count INTEGER NOT NULL DEFAULT 0,
      last_viewed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS acceptance_receipts (
      id TEXT PRIMARY KEY,
      proposal_id TEXT NOT NULL UNIQUE REFERENCES proposals(id) ON DELETE RESTRICT,
      proposal_slug TEXT NOT NULL,
      proposal_title TEXT NOT NULL,
      currency TEXT NOT NULL,
      signer_name TEXT NOT NULL,
      signer_email TEXT NOT NULL,
      signer_title TEXT NOT NULL DEFAULT '',
      signer_company TEXT NOT NULL DEFAULT '',
      signature_type TEXT NOT NULL CHECK (signature_type IN ('drawn','typed')),
      signature_data TEXT NOT NULL,
      signature_sha256 TEXT NOT NULL,
      selected_items_json TEXT NOT NULL,
      one_time_subtotal_cents INTEGER NOT NULL,
      monthly_subtotal_cents INTEGER NOT NULL,
      subtotal_cents INTEGER NOT NULL,
      tax_bps INTEGER NOT NULL,
      tax_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      deposit_percent INTEGER NOT NULL,
      deposit_cents INTEGER NOT NULL,
      balance_due_later_cents INTEGER NOT NULL,
      accepted_at TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      canonical_payload TEXT NOT NULL,
      receipt_hash TEXT NOT NULL,
      paid_at TEXT,
      payment_provider TEXT,
      payment_reference TEXT,
      paid_amount_cents INTEGER
    );

    CREATE TABLE IF NOT EXISTS proposal_views (
      id TEXT PRIMARY KEY,
      proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
      viewed_at TEXT NOT NULL,
      viewer_agent TEXT NOT NULL,
      viewer_ip_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checkout_sessions (
      id TEXT PRIMARY KEY,
      proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
      receipt_id TEXT NOT NULL REFERENCES acceptance_receipts(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('stripe','simulator')),
      external_session_id TEXT NOT NULL UNIQUE,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed','expired')),
      checkout_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS processed_webhook_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'stripe',
      processed_at TEXT NOT NULL,
      payload_hash TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_proposals_slug ON proposals(slug);
    CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status);
    CREATE INDEX IF NOT EXISTS idx_views_proposal_id ON proposal_views(proposal_id, viewed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_checkout_proposal_id ON checkout_sessions(proposal_id);
  `);
}

function seedInitialDataIfEmpty(db: Database.Database): void {
  const countRow = db.prepare("SELECT COUNT(*) as count FROM proposals").get() as { count: number };
  if (countRow.count > 0) return;

  const now = new Date();
  const isoMinusHours = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const validFuture = new Date(now.getTime() + 21 * 86_400_000).toISOString().slice(0, 10);

  // Proposal 1: /p/demo — Flagship interactive proposal ready to toggle, sign, and checkout!
  const demoId = "prop_kestrel_demo";
  const demoBlocks: ContentBlock[] = [
    {
      id: "blk_summary",
      type: "summary",
      eyebrow: "01 / EXECUTIVE SUMMARY",
      heading: "A category-defining brand architecture and high-velocity web flagship.",
      body: "Kestrel Labs has outgrown its early technical identity. Following your Series A announcement, enterprise buyers and design partners expect a web presence that matches the precision of your distributed inference engine. Over eight focused weeks, Studio North will reposition Kestrel's narrative, build an editorial design system, and ship a conversion-engineered Next.js marketing platform.",
    },
    {
      id: "blk_deliverables",
      type: "deliverables",
      eyebrow: "02 / SCOPE & DELIVERABLES",
      heading: "Designed for technical credibility and rapid self-serve adoption.",
      body: "Every deliverable is handed over in clean, documented source repositories with full ownership transferred upon final milestone payment.",
      bullets: [
        "Brand Narrative & Positioning Playbook — category messaging, ICP hierarchy, and founder deck narrative",
        "Visual Identity & Typography System — custom mark refinement, color architecture, diagram language, and Figma tokens",
        "Interactive Marketing Flagship — 8 bespoke responsive pages built in Next.js, Tailwind, and MDX docs architecture",
        "Interactive Product Benchmarks — live latency/throughput visualizers engineered for zero layout shift",
      ],
    },
    {
      id: "blk_timeline",
      type: "timeline",
      eyebrow: "03 / EIGHT-WEEK SCHEDULE",
      heading: "Weekly executive reviews with zero agency theater.",
      body: "You work directly with two principal designers and one staff frontend engineer. No account managers, no handoff loss.",
      bullets: [
        "Weeks 1–2 · Discovery, technical narrative architecture, and two visual direction monographs",
        "Weeks 3–4 · Complete identity system, diagram kit, and interactive homepage prototype",
        "Weeks 5–6 · Core marketing pages, pricing calculator, and CMS/MDX engineering",
        "Weeks 7–8 · Performance audit (99+ Lighthouse), analytics wiring, launch choreography, and team handoff",
      ],
    },
    {
      id: "blk_terms",
      type: "terms",
      eyebrow: "04 / ENGAGEMENT TERMS",
      heading: "Clear milestones, full IP transfer, and transparent cancellation.",
      body: "A 50% acceptance deposit reserves the dedicated sprint window starting the Monday following signature. The remaining 50% balance is invoiced upon final production launch. All custom design assets, Figma libraries, and source code transfer 100% to Kestrel Labs upon final payment. Proposal pricing remains locked through the validity date listed above.",
    },
  ];

  const demoItems: PricingItem[] = [
    {
      id: "item_brand_core",
      name: "Brand Architecture & Editorial Identity",
      description:
        "Positioning narrative, typography & color tokens, technical diagram language, and comprehensive Figma brand book.",
      unitPriceCents: 950_000, // $9,500
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "item_web_flagship",
      name: "Marketing Flagship Design & Next.js Build",
      description:
        "8 bespoke pages, interactive architecture diagrams, MDX changelog/blog, and Vercel production deployment.",
      unitPriceCents: 1_200_000, // $12,000
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "item_launch_film",
      name: "Product Launch Film (60s Kinetic Motion)",
      description:
        "Art-directed 60-second launch video tailored for X, LinkedIn, and your hero showcase with custom sound design.",
      unitPriceCents: 380_000, // $3,800
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "item_case_studies",
      name: "Customer Case Study Deep-Dives",
      description:
        "Interview, editorial write-up, and custom metric cards per enterprise customer story.",
      unitPriceCents: 140_000, // $1,400 each
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: false,
      quantity: 2,
      minQty: 1,
      maxQty: 6,
      allowQuantityChange: true,
    },
    {
      id: "item_advisory_retainer",
      name: "Post-Launch Design Systems Advisory",
      description:
        "Ongoing weekly design & frontend iteration sprints after launch (cancelable with 14 days notice).",
      unitPriceCents: 350_000, // $3,500/mo
      billingCycle: "monthly",
      isOptional: true,
      selectedByDefault: false,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
  ];

  // Proposal 2: AI Agent Retainer (sent)
  const vesperaId = "prop_vespera_ai";
  const vesperaBlocks: ContentBlock[] = [
    {
      id: "v_summary",
      type: "summary",
      eyebrow: "01 / EXECUTIVE SUMMARY",
      heading: "Production-hardened autonomous underwriting & compliance agents.",
      body: "Vespera's operations team currently reviews 1,400 vendor packets per month manually. We will engineer a deterministic graph-orchestrated agent pipeline with structured tool contracts, evaluation suites, and human-in-the-loop escalation queues.",
    },
    {
      id: "v_deliverables",
      type: "deliverables",
      eyebrow: "02 / ARCHITECTURE & SAFEGUARDS",
      heading: "Deterministic verification wrapped around frontier reasoning.",
      body: "Every workflow ships with full OpenTelemetry traces, strict schema validation, and automated regression evals.",
      bullets: [
        "Document ingestion & structured extraction pipeline with 99.2% schema validation pass rate",
        "Human approval queue with immutable audit trail for high-risk exceptions",
        "50-case golden evaluation suite wired into GitHub Actions CI",
      ],
    },
    {
      id: "v_terms",
      type: "terms",
      eyebrow: "03 / TERMS",
      heading: "50% deposit upon acceptance, monthly retainer billed on the 1st.",
      body: "All agent prompts, evaluation harnesses, and orchestration code belong exclusively to Vespera Financial Technologies.",
    },
  ];
  const vesperaItems: PricingItem[] = [
    {
      id: "v_item_arch",
      name: "Agent Architecture & Production Build",
      description: "Core graph workflow, deterministic guardrails, tool schemas, and CI eval pipeline.",
      unitPriceCents: 1_450_000, // $14,500
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "v_item_retainer",
      name: "Monthly Eval Tuning & Model Reliability Retainer",
      description: "Weekly eval reviews, prompt/tool drift monitoring, and SLA response.",
      unitPriceCents: 650_000, // $6,500/mo
      billingCycle: "monthly",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "v_item_slack",
      name: "Slack Approval Bot & Exception Triage UI",
      description: "One-click reviewer approvals directly in Slack with signed audit logging.",
      unitPriceCents: 320_000, // $3,200
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
  ];

  // Proposal 3: Signed & Paid (Solstice Objects)
  const solsticeId = "prop_solstice_paid";
  const solsticeBlocks: ContentBlock[] = [
    {
      id: "s_summary",
      type: "summary",
      eyebrow: "01 / EXECUTIVE SUMMARY",
      heading: "Editorial commerce replatform built for tactile architectural goods.",
      body: "Solstice Objects is transitioning from a legacy template storefront to a bespoke headless commerce flagship with editorial lookbooks, instant inventory sync, and sub-second page transitions.",
    },
    {
      id: "s_terms",
      type: "terms",
      eyebrow: "02 / TERMS & ACCEPTANCE",
      heading: "50% deposit due upon signing, 50% on production cutover.",
      body: "Full source code, Shopify Storefront API integration, and Sanity CMS schemas transfer upon final payment.",
    },
  ];
  const solsticeItems: PricingItem[] = [
    {
      id: "s_core",
      name: "Headless Editorial Storefront Build",
      description: "Custom product storytelling, cart drawer, checkout integration, and global edge caching.",
      unitPriceCents: 2_400_000, // $24,000
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "s_cms",
      name: "Editorial Lookbook CMS & Art Direction Templates",
      description: "Modular grid layouts for seasonal architectural collections and designer essays.",
      unitPriceCents: 450_000, // $4,500
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
  ];

  // Proposal 4: Signed, awaiting deposit (Atelier Nord)
  const nordId = "prop_atelier_signed";
  const nordBlocks: ContentBlock[] = [
    {
      id: "n_summary",
      type: "summary",
      eyebrow: "01 / EXECUTIVE SUMMARY",
      heading: "Design System Audit & Token Consolidation.",
      body: "A three-week technical audit of Atelier Nord's React component library to eliminate accessibility regressions, unify spacing/type tokens, and cut bundle overhead by 40%.",
    },
    {
      id: "n_terms",
      type: "terms",
      eyebrow: "02 / TERMS",
      heading: "50% deposit upon signature to begin sprint.",
      body: "Deliverables include a full token PR, Storybook documentation, and executive walkthrough.",
    },
  ];
  const nordItems: PricingItem[] = [
    {
      id: "n_audit",
      name: "Component Architecture & Accessibility Audit",
      description: "WCAG 2.2 AA review, token refactor, and interactive primitives cleanup.",
      unitPriceCents: 880_000, // $8,800
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "n_workshop",
      name: "Engineering Team Handoff Workshop",
      description: "Half-day live technical session with your frontend engineers.",
      unitPriceCents: 180_000, // $1,800
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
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

  const tx = db.transaction(() => {
    insertProposal.run({
      id: demoId,
      slug: "demo",
      title: "Brand Architecture & Web Flagship",
      subtitle: "Prepared exclusively for Kestrel Labs · Series A Repositioning",
      agency_name: "Studio North",
      agency_email: "partners@studionorth.co",
      agency_website: "https://studionorth.co",
      client_name: "Elena Vance",
      client_company: "Kestrel Labs",
      client_email: "elena@kestrellabs.io",
      cover_accent: "veridian",
      currency: "USD",
      tax_bps: 0,
      deposit_percent: 50,
      valid_until: validFuture,
      status: "viewed",
      blocks_json: JSON.stringify(demoBlocks),
      pricing_items_json: JSON.stringify(demoItems),
      view_count: 4,
      last_viewed_at: isoMinusHours(2),
      created_at: isoMinusHours(72),
      updated_at: isoMinusHours(2),
    });

    insertProposal.run({
      id: vesperaId,
      slug: "vespera-agent-retainer",
      title: "Autonomous Underwriting Agent Pipeline",
      subtitle: "Production AI Engineering & Monthly Reliability Retainer",
      agency_name: "Studio North",
      agency_email: "partners@studionorth.co",
      agency_website: "https://studionorth.co",
      client_name: "Marcus Chen",
      client_company: "Vespera Financial",
      client_email: "marcus@vesperafinancial.com",
      cover_accent: "obsidian",
      currency: "USD",
      tax_bps: 0,
      deposit_percent: 50,
      valid_until: validFuture,
      status: "sent",
      blocks_json: JSON.stringify(vesperaBlocks),
      pricing_items_json: JSON.stringify(vesperaItems),
      view_count: 1,
      last_viewed_at: isoMinusHours(18),
      created_at: isoMinusHours(48),
      updated_at: isoMinusHours(18),
    });

    insertProposal.run({
      id: solsticeId,
      slug: "solstice-commerce-replatform",
      title: "Editorial Commerce Replatform",
      subtitle: "Headless Storefront & Seasonal Monograph System",
      agency_name: "Studio North",
      agency_email: "partners@studionorth.co",
      agency_website: "https://studionorth.co",
      client_name: "Clara Lindholm",
      client_company: "Solstice Objects",
      client_email: "clara@solsticeobjects.com",
      cover_accent: "terracotta",
      currency: "USD",
      tax_bps: 825, // 8.25%
      deposit_percent: 50,
      valid_until: validFuture,
      status: "paid",
      blocks_json: JSON.stringify(solsticeBlocks),
      pricing_items_json: JSON.stringify(solsticeItems),
      view_count: 7,
      last_viewed_at: isoMinusHours(26),
      created_at: isoMinusHours(168),
      updated_at: isoMinusHours(24),
    });

    insertProposal.run({
      id: nordId,
      slug: "atelier-nord-audit",
      title: "Design System Audit & Token Refactor",
      subtitle: "Three-Week Principal Frontend Architecture Engagement",
      agency_name: "Studio North",
      agency_email: "partners@studionorth.co",
      agency_website: "https://studionorth.co",
      client_name: "Henrik Sorensen",
      client_company: "Atelier Nord",
      client_email: "henrik@ateliernord.dk",
      cover_accent: "cobalt",
      currency: "USD",
      tax_bps: 0,
      deposit_percent: 50,
      valid_until: validFuture,
      status: "signed",
      blocks_json: JSON.stringify(nordBlocks),
      pricing_items_json: JSON.stringify(nordItems),
      view_count: 3,
      last_viewed_at: isoMinusHours(6),
      created_at: isoMinusHours(96),
      updated_at: isoMinusHours(5),
    });

    // Real verifiable cryptographic receipt for Solstice (paid)
    const solsticePricing = calculateProposalTotals(solsticeItems, undefined, 825, 50, "USD");
    const solsticeAcceptedAt = isoMinusHours(25);
    const solsticeCrypto = buildCanonicalReceipt({
      proposalId: solsticeId,
      proposalSlug: "solstice-commerce-replatform",
      proposalTitle: "Editorial Commerce Replatform",
      pricing: solsticePricing,
      signerName: "Clara Lindholm",
      signerEmail: "clara@solsticeobjects.com",
      signerTitle: "Co-Founder & Creative Director",
      signerCompany: "Solstice Objects",
      signatureType: "typed",
      signatureData: "Clara Lindholm",
      acceptedAt: solsticeAcceptedAt,
      ipAddress: "198.51.100.42",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15",
    });

    insertReceipt.run({
      id: "rcpt_solstice_01",
      proposal_id: solsticeId,
      proposal_slug: "solstice-commerce-replatform",
      proposal_title: "Editorial Commerce Replatform",
      currency: "USD",
      signer_name: "Clara Lindholm",
      signer_email: "clara@solsticeobjects.com",
      signer_title: "Co-Founder & Creative Director",
      signer_company: "Solstice Objects",
      signature_type: "typed",
      signature_data: "Clara Lindholm",
      signature_sha256: solsticeCrypto.signatureSha256,
      selected_items_json: JSON.stringify(solsticePricing.selectedItems),
      one_time_subtotal_cents: solsticePricing.oneTimeSubtotalCents,
      monthly_subtotal_cents: solsticePricing.monthlySubtotalCents,
      subtotal_cents: solsticePricing.subtotalCents,
      tax_bps: solsticePricing.taxBps,
      tax_cents: solsticePricing.taxCents,
      total_cents: solsticePricing.totalCents,
      deposit_percent: solsticePricing.depositPercent,
      deposit_cents: solsticePricing.depositCents,
      balance_due_later_cents: solsticePricing.balanceDueLaterCents,
      accepted_at: solsticeAcceptedAt,
      ip_address: "198.51.100.42",
      user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15",
      canonical_payload: solsticeCrypto.canonicalPayload,
      receipt_hash: solsticeCrypto.receiptHash,
      paid_at: isoMinusHours(24),
      payment_provider: "stripe",
      payment_reference: "pi_3QdSolstice9281a",
      paid_amount_cents: solsticePricing.depositCents,
    });

    // Real verifiable cryptographic receipt for Atelier Nord (signed, awaiting deposit)
    const nordPricing = calculateProposalTotals(nordItems, undefined, 0, 50, "USD");
    const nordAcceptedAt = isoMinusHours(5);
    const nordCrypto = buildCanonicalReceipt({
      proposalId: nordId,
      proposalSlug: "atelier-nord-audit",
      proposalTitle: "Design System Audit & Token Refactor",
      pricing: nordPricing,
      signerName: "Henrik Sorensen",
      signerEmail: "henrik@ateliernord.dk",
      signerTitle: "VP of Engineering",
      signerCompany: "Atelier Nord",
      signatureType: "typed",
      signatureData: "Henrik Sorensen",
      acceptedAt: nordAcceptedAt,
      ipAddress: "203.0.113.19",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) Chrome/131.0",
    });

    insertReceipt.run({
      id: "rcpt_nord_01",
      proposal_id: nordId,
      proposal_slug: "atelier-nord-audit",
      proposal_title: "Design System Audit & Token Refactor",
      currency: "USD",
      signer_name: "Henrik Sorensen",
      signer_email: "henrik@ateliernord.dk",
      signer_title: "VP of Engineering",
      signer_company: "Atelier Nord",
      signature_type: "typed",
      signature_data: "Henrik Sorensen",
      signature_sha256: nordCrypto.signatureSha256,
      selected_items_json: JSON.stringify(nordPricing.selectedItems),
      one_time_subtotal_cents: nordPricing.oneTimeSubtotalCents,
      monthly_subtotal_cents: nordPricing.monthlySubtotalCents,
      subtotal_cents: nordPricing.subtotalCents,
      tax_bps: nordPricing.taxBps,
      tax_cents: nordPricing.taxCents,
      total_cents: nordPricing.totalCents,
      deposit_percent: nordPricing.depositPercent,
      deposit_cents: nordPricing.depositCents,
      balance_due_later_cents: nordPricing.balanceDueLaterCents,
      accepted_at: nordAcceptedAt,
      ip_address: "203.0.113.19",
      user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) Chrome/131.0",
      canonical_payload: nordCrypto.canonicalPayload,
      receipt_hash: nordCrypto.receiptHash,
      paid_at: null,
      payment_provider: null,
      payment_reference: null,
      paid_amount_cents: null,
    });

    // Seed realistic view telemetry
    insertView.run(randomUUID(), demoId, isoMinusHours(2), "Safari 18 · macOS", "ip_8f31a2c9");
    insertView.run(randomUUID(), demoId, isoMinusHours(9), "Chrome 131 · macOS", "ip_8f31a2c9");
    insertView.run(randomUUID(), nordId, isoMinusHours(6), "Chrome 131 · macOS", "ip_2b49d1e0");
    insertView.run(randomUUID(), vesperaId, isoMinusHours(18), "Arc · macOS", "ip_71cc40a4");
    insertView.run(randomUUID(), solsticeId, isoMinusHours(26), "Safari 17 · macOS", "ip_94ee12b1");
  });

  tx();
}
