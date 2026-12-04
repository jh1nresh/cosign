import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { calculateProposalTotals } from "./pricing";
import { buildCanonicalReceipt } from "./crypto";
import { ContentBlock, PricingItem } from "./types";

let cachedDb: Database.Database | null = null;
let cachedEnvKey: string | null = null;

export function getDbPath(): string {
  const explicit = process.env.COSIGN_DB_PATH?.trim();
  if (explicit) return path.resolve(explicit);
  return process.env.VERCEL ? path.join("/tmp", "cosign", "cosign.db") : path.join(process.cwd(), "data", "cosign.db");
}

export function resetDbConnectionForTests(): void {
  if (!cachedDb) return;
  try { cachedDb.close(); } catch { /* ignore */ }
  cachedDb = null;
  cachedEnvKey = null;
}

export function getDb(): Database.Database {
  const envKey = `${process.env.COSIGN_DB_PATH ?? ""}\0${process.env.VERCEL ?? ""}`;
  if (cachedDb && cachedEnvKey === envKey) return cachedDb;
  resetDbConnectionForTests();

  const targetPath = getDbPath();
  if (targetPath !== ":memory:") fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  const db = new Database(targetPath);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  db.pragma("temp_store = MEMORY");
  db.pragma("cache_size = -16000");
  db.pragma("busy_timeout = 5000");

  migrateSchema(db);
  if (process.env.COSIGN_SKIP_SEED !== "1") seedInitialDataIfEmpty(db);

  cachedDb = db;
  cachedEnvKey = envKey;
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
      estimated_total_cents INTEGER NOT NULL DEFAULT -1,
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
      one_time_subtotal_cents INTEGER NOT NULL CHECK (one_time_subtotal_cents >= 0),
      monthly_subtotal_cents INTEGER NOT NULL CHECK (monthly_subtotal_cents >= 0),
      subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
      tax_bps INTEGER NOT NULL CHECK (tax_bps >= 0 AND tax_bps <= 10000),
      tax_cents INTEGER NOT NULL CHECK (tax_cents >= 0),
      total_cents INTEGER NOT NULL CHECK (total_cents = subtotal_cents + tax_cents),
      deposit_percent INTEGER NOT NULL CHECK (deposit_percent >= 0 AND deposit_percent <= 100),
      deposit_cents INTEGER NOT NULL CHECK (deposit_cents >= 0 AND deposit_cents <= total_cents),
      balance_due_later_cents INTEGER NOT NULL CHECK (balance_due_later_cents = total_cents - deposit_cents),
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
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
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
    CREATE TABLE IF NOT EXISTS dashboard_rollup (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_proposals INTEGER NOT NULL DEFAULT 0,
      draft_count INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      viewed_count INTEGER NOT NULL DEFAULT 0,
      signed_count INTEGER NOT NULL DEFAULT 0,
      paid_count INTEGER NOT NULL DEFAULT 0,
      total_views INTEGER NOT NULL DEFAULT 0,
      pipeline_value_cents INTEGER NOT NULL DEFAULT 0,
      signed_value_cents INTEGER NOT NULL DEFAULT 0,
      deposits_collected_cents INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO dashboard_rollup (id) VALUES (1);
  `);

  const cols = db.prepare("PRAGMA table_info(proposals)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "estimated_total_cents")) {
    db.exec("ALTER TABLE proposals ADD COLUMN estimated_total_cents INTEGER NOT NULL DEFAULT -1;");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_proposals_slug ON proposals(slug);
    CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status);
    CREATE INDEX IF NOT EXISTS idx_proposals_updated_at ON proposals(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_proposals_uncomputed ON proposals(id) WHERE estimated_total_cents < 0;
    CREATE INDEX IF NOT EXISTS idx_views_proposal_id ON proposal_views(proposal_id, viewed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_views_viewed_at ON proposal_views(viewed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_checkout_proposal_id ON checkout_sessions(proposal_id);
    CREATE INDEX IF NOT EXISTS idx_checkout_proposal_provider ON checkout_sessions(proposal_id, provider);

    CREATE TRIGGER IF NOT EXISTS trg_rollup_proposals_insert AFTER INSERT ON proposals BEGIN
      UPDATE dashboard_rollup SET
        total_proposals = total_proposals + 1,
        draft_count = draft_count + (NEW.status = 'draft'),
        sent_count = sent_count + (NEW.status = 'sent'),
        viewed_count = viewed_count + (NEW.status = 'viewed'),
        signed_count = signed_count + (NEW.status = 'signed'),
        paid_count = paid_count + (NEW.status = 'paid'),
        total_views = total_views + NEW.view_count,
        pipeline_value_cents = pipeline_value_cents +
          (CASE WHEN NEW.status IN ('draft','sent','viewed') AND NEW.estimated_total_cents > 0 THEN NEW.estimated_total_cents ELSE 0 END)
      WHERE id = 1;
    END;
    CREATE TRIGGER IF NOT EXISTS trg_rollup_proposals_update AFTER UPDATE ON proposals BEGIN
      UPDATE dashboard_rollup SET
        draft_count = draft_count - (OLD.status = 'draft') + (NEW.status = 'draft'),
        sent_count = sent_count - (OLD.status = 'sent') + (NEW.status = 'sent'),
        viewed_count = viewed_count - (OLD.status = 'viewed') + (NEW.status = 'viewed'),
        signed_count = signed_count - (OLD.status = 'signed') + (NEW.status = 'signed'),
        paid_count = paid_count - (OLD.status = 'paid') + (NEW.status = 'paid'),
        total_views = total_views - OLD.view_count + NEW.view_count,
        pipeline_value_cents = pipeline_value_cents
          - (CASE WHEN OLD.status IN ('draft','sent','viewed') AND OLD.estimated_total_cents > 0 THEN OLD.estimated_total_cents ELSE 0 END)
          + (CASE WHEN NEW.status IN ('draft','sent','viewed') AND NEW.estimated_total_cents > 0 THEN NEW.estimated_total_cents ELSE 0 END)
      WHERE id = 1;
    END;
    CREATE TRIGGER IF NOT EXISTS trg_rollup_proposals_delete AFTER DELETE ON proposals BEGIN
      UPDATE dashboard_rollup SET
        total_proposals = total_proposals - 1,
        draft_count = draft_count - (OLD.status = 'draft'),
        sent_count = sent_count - (OLD.status = 'sent'),
        viewed_count = viewed_count - (OLD.status = 'viewed'),
        signed_count = signed_count - (OLD.status = 'signed'),
        paid_count = paid_count - (OLD.status = 'paid'),
        total_views = total_views - OLD.view_count,
        pipeline_value_cents = pipeline_value_cents
          - (CASE WHEN OLD.status IN ('draft','sent','viewed') AND OLD.estimated_total_cents > 0 THEN OLD.estimated_total_cents ELSE 0 END)
      WHERE id = 1;
    END;
    CREATE TRIGGER IF NOT EXISTS trg_rollup_receipts_insert AFTER INSERT ON acceptance_receipts BEGIN
      UPDATE dashboard_rollup SET
        signed_value_cents = signed_value_cents + NEW.total_cents,
        deposits_collected_cents = deposits_collected_cents + COALESCE(NEW.paid_amount_cents, 0)
      WHERE id = 1;
    END;
    CREATE TRIGGER IF NOT EXISTS trg_rollup_receipts_update AFTER UPDATE ON acceptance_receipts BEGIN
      UPDATE dashboard_rollup SET
        signed_value_cents = signed_value_cents - OLD.total_cents + NEW.total_cents,
        deposits_collected_cents = deposits_collected_cents - COALESCE(OLD.paid_amount_cents, 0) + COALESCE(NEW.paid_amount_cents, 0)
      WHERE id = 1;
    END;
    CREATE TRIGGER IF NOT EXISTS trg_rollup_receipts_delete AFTER DELETE ON acceptance_receipts BEGIN
      UPDATE dashboard_rollup SET
        signed_value_cents = signed_value_cents - OLD.total_cents,
        deposits_collected_cents = deposits_collected_cents - COALESCE(OLD.paid_amount_cents, 0)
      WHERE id = 1;
    END;
  `);

  const pCount = (db.prepare("SELECT COUNT(*) as c FROM proposals").get() as { c: number }).c;
  const rCount = (db.prepare("SELECT total_proposals as c FROM dashboard_rollup WHERE id = 1").get() as { c: number }).c;
  if (pCount !== rCount) {
    db.exec(`
      UPDATE dashboard_rollup SET
        total_proposals = (SELECT COUNT(*) FROM proposals),
        draft_count = (SELECT COUNT(*) FROM proposals WHERE status = 'draft'),
        sent_count = (SELECT COUNT(*) FROM proposals WHERE status = 'sent'),
        viewed_count = (SELECT COUNT(*) FROM proposals WHERE status = 'viewed'),
        signed_count = (SELECT COUNT(*) FROM proposals WHERE status = 'signed'),
        paid_count = (SELECT COUNT(*) FROM proposals WHERE status = 'paid'),
        total_views = COALESCE((SELECT SUM(view_count) FROM proposals), 0),
        pipeline_value_cents = COALESCE((SELECT SUM(estimated_total_cents) FROM proposals WHERE status IN ('draft','sent','viewed') AND estimated_total_cents > 0), 0),
        signed_value_cents = COALESCE((SELECT SUM(total_cents) FROM acceptance_receipts), 0),
        deposits_collected_cents = COALESCE((SELECT SUM(COALESCE(paid_amount_cents, 0)) FROM acceptance_receipts), 0)
      WHERE id = 1;
    `);
  }
}

const seedItem = (
  id: string,
  name: string,
  description: string,
  unitPriceCents: number,
  opts: Partial<PricingItem> = {}
): PricingItem => ({
  id, name, description, unitPriceCents, billingCycle: "one_time",
  isOptional: false, selectedByDefault: true, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false,
  ...opts,
});

function seedInitialDataIfEmpty(db: Database.Database): void {
  if ((db.prepare("SELECT COUNT(*) as c FROM proposals").get() as { c: number }).c > 0) return;

  const now = Date.now();
  const ago = (h: number) => new Date(now - h * 3600_000).toISOString();
  const validFuture = new Date(now + 21 * 86_400_000).toISOString().slice(0, 10);

  const seeds: Array<{
    id: string; slug: string; title: string; subtitle: string;
    clientName: string; clientCompany: string; clientEmail: string;
    coverAccent: string; taxBps: number; status: "sent" | "viewed" | "signed" | "paid";
    viewCount: number; hours: [number, number, number]; // [lastViewed, created, updated]
    blocks: ContentBlock[]; items: PricingItem[];
    signed?: { receiptId: string; title: string; hrs: number; ip: string; ua: string; paidHrs?: number; ref?: string };
  }> = [
    {
      id: "prop_kestrel_demo", slug: "demo",
      title: "Brand Architecture & Web Flagship",
      subtitle: "Prepared exclusively for Kestrel Labs · Series A Repositioning",
      clientName: "Elena Vance", clientCompany: "Kestrel Labs", clientEmail: "elena@kestrellabs.io",
      coverAccent: "veridian", taxBps: 0, status: "viewed", viewCount: 4, hours: [2, 72, 2],
      blocks: [
        { id: "blk_summary", type: "summary", eyebrow: "01 / EXECUTIVE SUMMARY", heading: "A category-defining brand architecture and high-velocity web flagship.", body: "Kestrel Labs has outgrown its early technical identity. Following your Series A announcement, enterprise buyers and design partners expect a web presence that matches the precision of your distributed inference engine. Over eight focused weeks, Studio North will reposition Kestrel's narrative, build an editorial design system, and ship a conversion-engineered Next.js marketing platform." },
        { id: "blk_deliverables", type: "deliverables", eyebrow: "02 / SCOPE & DELIVERABLES", heading: "Designed for technical credibility and rapid self-serve adoption.", body: "Every deliverable is handed over in clean, documented source repositories with full ownership transferred upon final milestone payment.", bullets: ["Brand Narrative & Positioning Playbook — category messaging, ICP hierarchy, and founder deck narrative", "Visual Identity & Typography System — custom mark refinement, color architecture, diagram language, and Figma tokens", "Interactive Marketing Flagship — 8 bespoke responsive pages built in Next.js, Tailwind, and MDX docs architecture", "Interactive Product Benchmarks — live latency/throughput visualizers engineered for zero layout shift"] },
        { id: "blk_timeline", type: "timeline", eyebrow: "03 / EIGHT-WEEK SCHEDULE", heading: "Weekly executive reviews with zero agency theater.", body: "You work directly with two principal designers and one staff frontend engineer. No account managers, no handoff loss.", bullets: ["Weeks 1–2 · Discovery, technical narrative architecture, and two visual direction monographs", "Weeks 3–4 · Complete identity system, diagram kit, and interactive homepage prototype", "Weeks 5–6 · Core marketing pages, pricing calculator, and CMS/MDX engineering", "Weeks 7–8 · Performance audit (99+ Lighthouse), analytics wiring, launch choreography, and team handoff"] },
        { id: "blk_terms", type: "terms", eyebrow: "04 / ENGAGEMENT TERMS", heading: "Clear milestones, full IP transfer, and transparent cancellation.", body: "A 50% acceptance deposit reserves the dedicated sprint window starting the Monday following signature. The remaining 50% balance is invoiced upon final production launch. All custom design assets, Figma libraries, and source code transfer 100% to Kestrel Labs upon final payment. Proposal pricing remains locked through the validity date listed above." },
      ],
      items: [
        seedItem("item_brand_core", "Brand Architecture & Editorial Identity", "Positioning narrative, typography & color tokens, technical diagram language, and comprehensive Figma brand book.", 950_000),
        seedItem("item_web_flagship", "Marketing Flagship Design & Next.js Build", "8 bespoke pages, interactive architecture diagrams, MDX changelog/blog, and Vercel production deployment.", 1_200_000),
        seedItem("item_launch_film", "Product Launch Film (60s Kinetic Motion)", "Art-directed 60-second launch video tailored for X, LinkedIn, and your hero showcase with custom sound design.", 380_000, { isOptional: true, selectedByDefault: true }),
        seedItem("item_case_studies", "Customer Case Study Deep-Dives", "Interview, editorial write-up, and custom metric cards per enterprise customer story.", 140_000, { isOptional: true, selectedByDefault: false, quantity: 2, minQty: 1, maxQty: 6, allowQuantityChange: true }),
        seedItem("item_advisory_retainer", "Post-Launch Design Systems Advisory", "Ongoing weekly design & frontend iteration sprints after launch (cancelable with 14 days notice).", 350_000, { billingCycle: "monthly", isOptional: true, selectedByDefault: false }),
      ],
    },
    {
      id: "prop_vespera_ai", slug: "vespera-agent-retainer",
      title: "Autonomous Underwriting Agent Pipeline",
      subtitle: "Production AI Engineering & Monthly Reliability Retainer",
      clientName: "Marcus Chen", clientCompany: "Vespera Financial", clientEmail: "marcus@vesperafinancial.com",
      coverAccent: "obsidian", taxBps: 0, status: "sent", viewCount: 1, hours: [18, 48, 18],
      blocks: [
        { id: "v_summary", type: "summary", eyebrow: "01 / EXECUTIVE SUMMARY", heading: "Production-hardened autonomous underwriting & compliance agents.", body: "Vespera's operations team currently reviews 1,400 vendor packets per month manually. We will engineer a deterministic graph-orchestrated agent pipeline with structured tool contracts, evaluation suites, and human-in-the-loop escalation queues." },
        { id: "v_deliverables", type: "deliverables", eyebrow: "02 / ARCHITECTURE & SAFEGUARDS", heading: "Deterministic verification wrapped around frontier reasoning.", body: "Every workflow ships with full OpenTelemetry traces, strict schema validation, and automated regression evals.", bullets: ["Document ingestion & structured extraction pipeline with 99.2% schema validation pass rate", "Human approval queue with immutable audit trail for high-risk exceptions", "50-case golden evaluation suite wired into GitHub Actions CI"] },
        { id: "v_terms", type: "terms", eyebrow: "03 / TERMS", heading: "50% deposit upon acceptance, monthly retainer billed on the 1st.", body: "All agent prompts, evaluation harnesses, and orchestration code belong exclusively to Vespera Financial Technologies." },
      ],
      items: [
        seedItem("v_item_arch", "Agent Architecture & Production Build", "Core graph workflow, deterministic guardrails, tool schemas, and CI eval pipeline.", 1_450_000),
        seedItem("v_item_retainer", "Monthly Eval Tuning & Model Reliability Retainer", "Weekly eval reviews, prompt/tool drift monitoring, and SLA response.", 650_000, { billingCycle: "monthly" }),
        seedItem("v_item_slack", "Slack Approval Bot & Exception Triage UI", "One-click reviewer approvals directly in Slack with signed audit logging.", 320_000, { isOptional: true, selectedByDefault: true }),
      ],
    },
    {
      id: "prop_solstice_paid", slug: "solstice-commerce-replatform",
      title: "Editorial Commerce Replatform",
      subtitle: "Headless Storefront & Seasonal Monograph System",
      clientName: "Clara Lindholm", clientCompany: "Solstice Objects", clientEmail: "clara@solsticeobjects.com",
      coverAccent: "terracotta", taxBps: 825, status: "paid", viewCount: 7, hours: [26, 168, 24],
      blocks: [
        { id: "s_summary", type: "summary", eyebrow: "01 / EXECUTIVE SUMMARY", heading: "Editorial commerce replatform built for tactile architectural goods.", body: "Solstice Objects is transitioning from a legacy template storefront to a bespoke headless commerce flagship with editorial lookbooks, instant inventory sync, and sub-second page transitions." },
        { id: "s_terms", type: "terms", eyebrow: "02 / TERMS & ACCEPTANCE", heading: "50% deposit due upon signing, 50% on production cutover.", body: "Full source code, Shopify Storefront API integration, and Sanity CMS schemas transfer upon final payment." },
      ],
      items: [
        seedItem("s_core", "Headless Editorial Storefront Build", "Custom product storytelling, cart drawer, checkout integration, and global edge caching.", 2_400_000),
        seedItem("s_cms", "Editorial Lookbook CMS & Art Direction Templates", "Modular grid layouts for seasonal architectural collections and designer essays.", 450_000, { isOptional: true, selectedByDefault: true }),
      ],
      signed: { receiptId: "rcpt_solstice_01", title: "Co-Founder & Creative Director", hrs: 25, ip: "198.51.100.42", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15", paidHrs: 24, ref: "pi_3QdSolstice9281a" },
    },
    {
      id: "prop_atelier_signed", slug: "atelier-nord-audit",
      title: "Design System Audit & Token Refactor",
      subtitle: "Three-Week Principal Frontend Architecture Engagement",
      clientName: "Henrik Sorensen", clientCompany: "Atelier Nord", clientEmail: "henrik@ateliernord.dk",
      coverAccent: "cobalt", taxBps: 0, status: "signed", viewCount: 3, hours: [6, 96, 5],
      blocks: [
        { id: "n_summary", type: "summary", eyebrow: "01 / EXECUTIVE SUMMARY", heading: "Design System Audit & Token Consolidation.", body: "A three-week technical audit of Atelier Nord's React component library to eliminate accessibility regressions, unify spacing/type tokens, and cut bundle overhead by 40%." },
        { id: "n_terms", type: "terms", eyebrow: "02 / TERMS", heading: "50% deposit upon signature to begin sprint.", body: "Deliverables include a full token PR, Storybook documentation, and executive walkthrough." },
      ],
      items: [
        seedItem("n_audit", "Component Architecture & Accessibility Audit", "WCAG 2.2 AA review, token refactor, and interactive primitives cleanup.", 880_000),
        seedItem("n_workshop", "Engineering Team Handoff Workshop", "Half-day live technical session with your frontend engineers.", 180_000, { isOptional: true, selectedByDefault: true }),
      ],
      signed: { receiptId: "rcpt_nord_01", title: "VP of Engineering", hrs: 5, ip: "203.0.113.19", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) Chrome/131.0" },
    },
  ];

  const insP = db.prepare(`INSERT INTO proposals (id,slug,title,subtitle,agency_name,agency_email,agency_website,client_name,client_company,client_email,cover_accent,currency,tax_bps,deposit_percent,valid_until,status,blocks_json,pricing_items_json,estimated_total_cents,view_count,last_viewed_at,created_at,updated_at) VALUES (@id,@slug,@title,@subtitle,'Studio North','partners@studionorth.co','https://studionorth.co',@client_name,@client_company,@client_email,@cover_accent,'USD',@tax_bps,50,@valid_until,@status,@blocks_json,@pricing_items_json,@est,@view_count,@last_viewed_at,@created_at,@updated_at)`);
  const insR = db.prepare(`INSERT INTO acceptance_receipts (id,proposal_id,proposal_slug,proposal_title,currency,signer_name,signer_email,signer_title,signer_company,signature_type,signature_data,signature_sha256,selected_items_json,one_time_subtotal_cents,monthly_subtotal_cents,subtotal_cents,tax_bps,tax_cents,total_cents,deposit_percent,deposit_cents,balance_due_later_cents,accepted_at,ip_address,user_agent,canonical_payload,receipt_hash,paid_at,payment_provider,payment_reference,paid_amount_cents) VALUES (@id,@proposal_id,@proposal_slug,@proposal_title,'USD',@signer_name,@signer_email,@signer_title,@signer_company,'typed',@signature_data,@signature_sha256,@selected_items_json,@one_time,@monthly,@subtotal,@tax_bps,@tax,@total,@deposit_pct,@deposit,@balance,@accepted_at,@ip,@ua,@canonical,@hash,@paid_at,@provider,@ref,@paid_amt)`);
  const insV = db.prepare("INSERT INTO proposal_views (id,proposal_id,viewed_at,viewer_agent,viewer_ip_hash) VALUES (?,?,?,?,?)");

  db.transaction(() => {
    for (const s of seeds) {
      const p = calculateProposalTotals(s.items, undefined, s.taxBps, 50, "USD");
      insP.run({
        id: s.id, slug: s.slug, title: s.title, subtitle: s.subtitle,
        client_name: s.clientName, client_company: s.clientCompany, client_email: s.clientEmail,
        cover_accent: s.coverAccent, tax_bps: s.taxBps, valid_until: validFuture, status: s.status,
        blocks_json: JSON.stringify(s.blocks), pricing_items_json: JSON.stringify(s.items),
        est: p.totalCents, view_count: s.viewCount,
        last_viewed_at: ago(s.hours[0]), created_at: ago(s.hours[1]), updated_at: ago(s.hours[2]),
      });
      if (s.signed) {
        const acceptedAt = ago(s.signed.hrs);
        const c = buildCanonicalReceipt({
          proposalId: s.id, proposalSlug: s.slug, proposalTitle: s.title, pricing: p,
          signerName: s.clientName, signerEmail: s.clientEmail, signerTitle: s.signed.title,
          signerCompany: s.clientCompany, signatureType: "typed", signatureData: s.clientName,
          acceptedAt, ipAddress: s.signed.ip, userAgent: s.signed.ua,
        });
        insR.run({
          id: s.signed.receiptId, proposal_id: s.id, proposal_slug: s.slug, proposal_title: s.title,
          signer_name: s.clientName, signer_email: s.clientEmail, signer_title: s.signed.title,
          signer_company: s.clientCompany, signature_data: s.clientName, signature_sha256: c.signatureSha256,
          selected_items_json: JSON.stringify(p.selectedItems),
          one_time: p.oneTimeSubtotalCents, monthly: p.monthlySubtotalCents, subtotal: p.subtotalCents,
          tax_bps: p.taxBps, tax: p.taxCents, total: p.totalCents, deposit_pct: p.depositPercent,
          deposit: p.depositCents, balance: p.balanceDueLaterCents, accepted_at: acceptedAt,
          ip: s.signed.ip, ua: s.signed.ua, canonical: c.canonicalPayload, hash: c.receiptHash,
          paid_at: s.signed.paidHrs ? ago(s.signed.paidHrs) : null,
          provider: s.signed.ref ? "stripe" : null, ref: s.signed.ref ?? null,
          paid_amt: s.signed.ref ? p.depositCents : null,
        });
      }
    }
    const views: Array<[string, number, string, string]> = [
      ["prop_kestrel_demo", 2, "Safari 18 · macOS", "ip_8f31a2c9"],
      ["prop_kestrel_demo", 9, "Chrome 131 · macOS", "ip_8f31a2c9"],
      ["prop_atelier_signed", 6, "Chrome 131 · macOS", "ip_2b49d1e0"],
      ["prop_vespera_ai", 18, "Arc · macOS", "ip_71cc40a4"],
      ["prop_solstice_paid", 26, "Safari 17 · macOS", "ip_94ee12b1"],
    ];
    for (const [pid, hrs, ua, ip] of views) insV.run(randomUUID(), pid, ago(hrs), ua, ip);
  })();
}
