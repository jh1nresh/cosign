import type Database from "better-sqlite3";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getDb } from "./db";
import {
  AcceptanceReceipt, CheckoutSessionRecord, ContentBlock, CoverAccent,
  DashboardMetrics, ItemSelectionInput, PricingItem, Proposal, ProposalStatus, SignatureType,
} from "./types";
import {
  calculateProposalTotals, PricingValidationError,
  validateDepositPercent, validatePricingItem, validateTaxBps,
} from "./pricing";
import { buildCanonicalReceipt, sha256Hex } from "./crypto";
import {
  assertSafeUrl, normalizeSlug, sanitizePlainText, SecurityValidationError,
  validateEmail, validateIsoDate, validateSignaturePayload,
} from "./sanitize";
import { createStripeDepositSession, isStripeConfigured } from "./stripe";

export class DomainError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "DomainError";
    this.statusCode = statusCode;
  }
}

const VALID_ACCENTS = new Set<CoverAccent>(["veridian", "obsidian", "terracotta", "cobalt", "espresso"]);
const VALID_BLOCK_TYPES = new Set(["summary", "deliverables", "timeline", "testimonial", "terms", "note"]);
const VALID_CURRENCIES = new Set(["USD", "EUR", "GBP"]);

interface ProposalRow {
  id: string; slug: string; title: string; subtitle: string;
  agency_name: string; agency_email: string; agency_website: string;
  client_name: string; client_company: string; client_email: string;
  cover_accent: CoverAccent; currency: string; tax_bps: number; deposit_percent: number;
  valid_until: string | null; status: ProposalStatus; blocks_json: string; pricing_items_json: string;
  view_count: number; last_viewed_at: string | null; created_at: string; updated_at: string;
}

interface ReceiptRow {
  id: string; proposal_id: string; proposal_slug: string; proposal_title: string; currency: string;
  signer_name: string; signer_email: string; signer_title: string; signer_company: string;
  signature_type: SignatureType; signature_data: string; signature_sha256: string;
  selected_items_json: string; one_time_subtotal_cents: number; monthly_subtotal_cents: number;
  subtotal_cents: number; tax_bps: number; tax_cents: number; total_cents: number;
  deposit_percent: number; deposit_cents: number; balance_due_later_cents: number;
  accepted_at: string; ip_address: string; user_agent: string;
  canonical_payload: string; receipt_hash: string;
  paid_at: string | null; payment_provider: "stripe" | "simulator" | null;
  payment_reference: string | null; paid_amount_cents: number | null;
}

interface CheckoutRow {
  id: string; proposal_id: string; receipt_id: string; provider: "stripe" | "simulator";
  external_session_id: string; amount_cents: number; currency: string;
  status: "open" | "completed" | "expired"; checkout_url: string;
  created_at: string; completed_at: string | null;
}

interface RollupRow {
  total_proposals: number; draft_count: number; sent_count: number; viewed_count: number;
  signed_count: number; paid_count: number; total_views: number;
  pipeline_value_cents: number; signed_value_cents: number; deposits_collected_cents: number;
}

interface ExpandedProposalRow { proposals: ProposalRow; acceptance_receipts: ReceiptRow }

const JOIN_SELECT = "SELECT proposals.*, acceptance_receipts.* FROM proposals LEFT JOIN acceptance_receipts ON acceptance_receipts.proposal_id = proposals.id";

interface StoreStmts {
  listProposals: Database.Statement;
  getProposalById: Database.Statement;
  getProposalBySlug: Database.Statement;
  hasSlug: Database.Statement;
  hasOtherSlug: Database.Statement;
  insertProposal: Database.Statement;
  updateProposalAtomic: Database.Statement;
  deleteProposalAtomic: Database.Statement;
  lockProposalForSign: Database.Statement;
  insertReceipt: Database.Statement;
  getReceiptById: Database.Statement;
  getReceiptByProposalId: Database.Statement;
  insertCheckout: Database.Statement;
  getCheckoutById: Database.Statement;
  getProposalByExternalSession: Database.Statement;
  hasLiveStripeSession: Database.Statement;
  hasWebhookEvent: Database.Statement;
  insertWebhookIgnore: Database.Statement;
  markReceiptPaid: Database.Statement;
  markProposalPaid: Database.Statement;
  markCheckoutCompleted: Database.Statement;
  getRollup: Database.Statement;
  getUncomputedProposals: Database.Statement;
  getRecentViews: Database.Statement;
  recordViewTx: (slug: string, now: string, agent: string, ipHash: string) => { viewCount: number; status: ProposalStatus };
  backfillEstimatedTx: (rows: Array<{ id: string; est: number }>) => void;
}

const stmtCache = new WeakMap<Database.Database, StoreStmts>();

function getStmts(db: Database.Database): StoreStmts {
  const cached = stmtCache.get(db);
  if (cached) return cached;

  const bumpView = db.prepare(`UPDATE proposals SET view_count = view_count + 1, last_viewed_at = ?, status = CASE WHEN status = 'sent' THEN 'viewed' ELSE status END WHERE slug = ? RETURNING id, view_count, status`);
  const insertView = db.prepare("INSERT INTO proposal_views (id, proposal_id, viewed_at, viewer_agent, viewer_ip_hash) VALUES (?, ?, ?, ?, ?)");
  const setEst = db.prepare("UPDATE proposals SET estimated_total_cents = ? WHERE id = ?");

  const stmts: StoreStmts = {
    listProposals: db.prepare(`${JOIN_SELECT} ORDER BY proposals.updated_at DESC`).expand(true),
    getProposalById: db.prepare(`${JOIN_SELECT} WHERE proposals.id = ?`).expand(true),
    getProposalBySlug: db.prepare(`${JOIN_SELECT} WHERE proposals.slug = ?`).expand(true),
    hasSlug: db.prepare("SELECT id FROM proposals WHERE slug = ?"),
    hasOtherSlug: db.prepare("SELECT id FROM proposals WHERE slug = ? AND id != ?"),
    insertProposal: db.prepare(`INSERT INTO proposals (id,slug,title,subtitle,agency_name,agency_email,agency_website,client_name,client_company,client_email,cover_accent,currency,tax_bps,deposit_percent,valid_until,status,blocks_json,pricing_items_json,estimated_total_cents,view_count,last_viewed_at,created_at,updated_at) VALUES (@id,@slug,@title,@subtitle,@agency_name,@agency_email,@agency_website,@client_name,@client_company,@client_email,@cover_accent,@currency,@tax_bps,@deposit_percent,@valid_until,@status,@blocks_json,@pricing_items_json,@estimated_total_cents,0,NULL,@created_at,@updated_at)`),
    updateProposalAtomic: db.prepare(`UPDATE proposals SET slug=@slug,title=@title,subtitle=@subtitle,agency_name=@agency_name,agency_email=@agency_email,agency_website=@agency_website,client_name=@client_name,client_company=@client_company,client_email=@client_email,cover_accent=@cover_accent,currency=@currency,tax_bps=@tax_bps,deposit_percent=@deposit_percent,valid_until=@valid_until,status=@status,blocks_json=@blocks_json,pricing_items_json=@pricing_items_json,estimated_total_cents=@estimated_total_cents,updated_at=@updated_at WHERE id=@id AND status IN ('draft','sent','viewed') AND NOT EXISTS (SELECT 1 FROM acceptance_receipts WHERE proposal_id=@id)`),
    deleteProposalAtomic: db.prepare(`DELETE FROM proposals WHERE id=? AND status IN ('draft','sent','viewed') AND NOT EXISTS (SELECT 1 FROM acceptance_receipts WHERE proposal_id=?)`),
    lockProposalForSign: db.prepare("UPDATE proposals SET status='signed', updated_at=? WHERE id=? AND status IN ('draft','sent','viewed')"),
    insertReceipt: db.prepare(`INSERT INTO acceptance_receipts (id,proposal_id,proposal_slug,proposal_title,currency,signer_name,signer_email,signer_title,signer_company,signature_type,signature_data,signature_sha256,selected_items_json,one_time_subtotal_cents,monthly_subtotal_cents,subtotal_cents,tax_bps,tax_cents,total_cents,deposit_percent,deposit_cents,balance_due_later_cents,accepted_at,ip_address,user_agent,canonical_payload,receipt_hash,paid_at,payment_provider,payment_reference,paid_amount_cents) VALUES (@id,@proposal_id,@proposal_slug,@proposal_title,@currency,@signer_name,@signer_email,@signer_title,@signer_company,@signature_type,@signature_data,@signature_sha256,@selected_items_json,@one_time_subtotal_cents,@monthly_subtotal_cents,@subtotal_cents,@tax_bps,@tax_cents,@total_cents,@deposit_percent,@deposit_cents,@balance_due_later_cents,@accepted_at,@ip_address,@user_agent,@canonical_payload,@receipt_hash,NULL,NULL,NULL,NULL)`),
    getReceiptById: db.prepare("SELECT * FROM acceptance_receipts WHERE id = ?"),
    getReceiptByProposalId: db.prepare("SELECT * FROM acceptance_receipts WHERE proposal_id = ?"),
    insertCheckout: db.prepare("INSERT INTO checkout_sessions (id,proposal_id,receipt_id,provider,external_session_id,amount_cents,currency,status,checkout_url,created_at,completed_at) VALUES (?,?,?,?,?,?,?,'open',?,?,NULL)"),
    getCheckoutById: db.prepare("SELECT * FROM checkout_sessions WHERE id = ?"),
    getProposalByExternalSession: db.prepare("SELECT proposal_id FROM checkout_sessions WHERE external_session_id = ?"),
    hasLiveStripeSession: db.prepare("SELECT 1 as ok FROM checkout_sessions WHERE proposal_id = ? AND provider = 'stripe' LIMIT 1"),
    hasWebhookEvent: db.prepare("SELECT 1 as ok FROM processed_webhook_events WHERE event_id = ?"),
    insertWebhookIgnore: db.prepare("INSERT OR IGNORE INTO processed_webhook_events (event_id,event_type,provider,processed_at,payload_hash) VALUES (?,?,?,?,?)"),
    markReceiptPaid: db.prepare("UPDATE acceptance_receipts SET paid_at=COALESCE(paid_at,?), payment_provider=COALESCE(payment_provider,?), payment_reference=COALESCE(payment_reference,?), paid_amount_cents=COALESCE(paid_amount_cents,?) WHERE proposal_id=?"),
    markProposalPaid: db.prepare("UPDATE proposals SET status='paid', updated_at=? WHERE id=? AND status IN ('signed','paid')"),
    markCheckoutCompleted: db.prepare("UPDATE checkout_sessions SET status='completed', completed_at=COALESCE(completed_at,?) WHERE external_session_id=?"),
    getRollup: db.prepare("SELECT * FROM dashboard_rollup WHERE id = 1"),
    getUncomputedProposals: db.prepare("SELECT id, pricing_items_json, tax_bps, deposit_percent, currency FROM proposals WHERE estimated_total_cents < 0"),
    getRecentViews: db.prepare(`SELECT v.id, v.proposal_id as proposalId, p.title as proposalTitle, p.slug as proposalSlug, p.client_company as clientCompany, v.viewed_at as viewedAt, v.viewer_agent as viewerAgent FROM proposal_views v JOIN proposals p ON p.id = v.proposal_id ORDER BY v.viewed_at DESC LIMIT 10`),
    recordViewTx: db.transaction((slug: string, now: string, agent: string, ipHash: string) => {
      const u = bumpView.get(now, slug) as { id: string; view_count: number; status: ProposalStatus } | undefined;
      if (!u) throw new DomainError("Proposal not found.", 404);
      insertView.run(randomUUID(), u.id, now, agent, ipHash);
      return { viewCount: u.view_count, status: u.status };
    }),
    backfillEstimatedTx: db.transaction((rows: Array<{ id: string; est: number }>) => {
      for (const row of rows) setEst.run(row.est, row.id);
    }),
  };

  stmtCache.set(db, stmts);
  return stmts;
}

const mapReceipt = (r: ReceiptRow): AcceptanceReceipt => ({
  id: r.id, proposalId: r.proposal_id, proposalSlug: r.proposal_slug, proposalTitle: r.proposal_title,
  currency: r.currency, signerName: r.signer_name, signerEmail: r.signer_email,
  signerTitle: r.signer_title, signerCompany: r.signer_company,
  signatureType: r.signature_type, signatureData: r.signature_data, signatureSha256: r.signature_sha256,
  selectedItems: JSON.parse(r.selected_items_json),
  oneTimeSubtotalCents: r.one_time_subtotal_cents, monthlySubtotalCents: r.monthly_subtotal_cents,
  subtotalCents: r.subtotal_cents, taxBps: r.tax_bps, taxCents: r.tax_cents, totalCents: r.total_cents,
  depositPercent: r.deposit_percent, depositCents: r.deposit_cents, balanceDueLaterCents: r.balance_due_later_cents,
  acceptedAt: r.accepted_at, ipAddress: r.ip_address, userAgent: r.user_agent,
  canonicalPayload: r.canonical_payload, receiptHash: r.receipt_hash,
  paidAt: r.paid_at, paymentProvider: r.payment_provider,
  paymentReference: r.payment_reference, paidAmountCents: r.paid_amount_cents,
});

const mapProposal = ({ proposals: p, acceptance_receipts: r }: ExpandedProposalRow): Proposal => ({
  id: p.id, slug: p.slug, title: p.title, subtitle: p.subtitle,
  agencyName: p.agency_name, agencyEmail: p.agency_email, agencyWebsite: p.agency_website,
  clientName: p.client_name, clientCompany: p.client_company, clientEmail: p.client_email,
  coverAccent: p.cover_accent, currency: p.currency, taxBps: p.tax_bps,
  depositPercent: p.deposit_percent, validUntil: p.valid_until, status: p.status,
  blocks: JSON.parse(p.blocks_json), pricingItems: JSON.parse(p.pricing_items_json),
  viewCount: p.view_count, lastViewedAt: p.last_viewed_at, createdAt: p.created_at, updatedAt: p.updated_at,
  receipt: r?.id ? mapReceipt(r) : null,
});

const mapCheckout = (c: CheckoutRow): CheckoutSessionRecord => ({
  id: c.id, proposalId: c.proposal_id, receiptId: c.receipt_id, provider: c.provider,
  externalSessionId: c.external_session_id, amountCents: c.amount_cents, currency: c.currency,
  status: c.status, checkoutUrl: c.checkout_url, createdAt: c.created_at, completedAt: c.completed_at,
});

export const isProposalExpired = (validUntil: string | null, now = new Date()): boolean =>
  Boolean(validUntil && now.toISOString().slice(0, 10) > validUntil);

function sanitizeBlocks(raw: unknown): ContentBlock[] {
  if (!Array.isArray(raw)) throw new DomainError("blocks must be an array.");
  if (raw.length > 30) throw new DomainError("A proposal may contain at most 30 content blocks.");
  return raw.map((item, idx) => {
    if (!item || typeof item !== "object") throw new DomainError(`Invalid block at index ${idx}.`);
    const b = item as Record<string, unknown>;
    const bullets = Array.isArray(b.bullets)
      ? b.bullets.slice(0, 20).map((x, j) => sanitizePlainText(x, 400, `block.bullets[${j}]`)).filter(Boolean)
      : undefined;
    const linkLabel = typeof b.linkLabel === "string" && b.linkLabel.trim() ? sanitizePlainText(b.linkLabel, 120, "block.linkLabel") : undefined;
    const linkUrl = typeof b.linkUrl === "string" && b.linkUrl.trim() ? assertSafeUrl(b.linkUrl, `blocks[${idx}].linkUrl`) : undefined;
    return {
      id: typeof b.id === "string" && b.id.trim() ? sanitizePlainText(b.id, 64, "block.id") : `blk_${randomUUID().slice(0, 8)}`,
      type: (typeof b.type === "string" && VALID_BLOCK_TYPES.has(b.type) ? b.type : "note") as ContentBlock["type"],
      eyebrow: sanitizePlainText(b.eyebrow ?? "", 80, "block.eyebrow"),
      heading: sanitizePlainText(b.heading ?? "", 200, "block.heading"),
      body: sanitizePlainText(b.body ?? "", 8000, "block.body"),
      ...(bullets?.length ? { bullets } : {}),
      ...(linkLabel ? { linkLabel } : {}),
      ...(linkUrl ? { linkUrl } : {}),
    };
  });
}

function sanitizePricingItems(raw: unknown): PricingItem[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new DomainError("pricingItems must be a non-empty array.");
  if (raw.length > 50) throw new DomainError("A proposal may contain at most 50 pricing items.");
  const seen = new Set<string>();
  return raw.map((entry, idx) => {
    if (!entry || typeof entry !== "object") throw new DomainError(`Invalid pricing item at index ${idx}.`);
    const r = entry as Record<string, unknown>;
    const id = typeof r.id === "string" && r.id.trim() ? sanitizePlainText(r.id, 64, `pricingItems[${idx}].id`) : `item_${randomUUID().slice(0, 8)}`;
    if (seen.has(id)) throw new DomainError(`Duplicate pricing item id: ${id}`);
    seen.add(id);
    const name = sanitizePlainText(r.name ?? "", 160, `pricingItems[${idx}].name`);
    if (!name) throw new DomainError(`Pricing item at index ${idx} requires a name.`);
    return validatePricingItem({
      id, name,
      description: sanitizePlainText(r.description ?? "", 600, `pricingItems[${idx}].description`),
      unitPriceCents: Number(r.unitPriceCents),
      billingCycle: r.billingCycle === "monthly" ? "monthly" : "one_time",
      isOptional: Boolean(r.isOptional),
      selectedByDefault: r.isOptional ? Boolean(r.selectedByDefault) : true,
      quantity: Number(r.quantity ?? 1),
      minQty: Number(r.minQty ?? 1),
      maxQty: Number(r.maxQty ?? 1),
      allowQuantityChange: Boolean(r.allowQuantityChange),
    });
  });
}

export function listProposals(): Proposal[] {
  return (getStmts(getDb()).listProposals.all() as ExpandedProposalRow[]).map(mapProposal);
}

export function getProposalById(id: string): Proposal | null {
  const row = getStmts(getDb()).getProposalById.get(id) as ExpandedProposalRow | undefined;
  return row ? mapProposal(row) : null;
}

export function getProposalBySlug(slug: string): Proposal | null {
  const row = getStmts(getDb()).getProposalBySlug.get(slug) as ExpandedProposalRow | undefined;
  return row ? mapProposal(row) : null;
}

export interface CreateProposalInput {
  slug?: string; title: string; subtitle?: string;
  agencyName?: string; agencyEmail?: string; agencyWebsite?: string;
  clientName: string; clientCompany: string; clientEmail?: string;
  coverAccent?: CoverAccent; currency?: string; taxBps?: number; depositPercent?: number;
  validUntil?: string | null; status?: "draft" | "sent";
  blocks?: ContentBlock[]; pricingItems?: PricingItem[];
}

export function createProposal(input: CreateProposalInput): Proposal {
  const stmts = getStmts(getDb());
  const now = new Date().toISOString();
  const id = `prop_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const title = sanitizePlainText(input.title, 180, "title");
  if (!title) throw new DomainError("Proposal title is required.");
  const clientName = sanitizePlainText(input.clientName, 120, "clientName");
  const clientCompany = sanitizePlainText(input.clientCompany, 120, "clientCompany");
  if (!clientName || !clientCompany) throw new DomainError("Client name and company are required.");

  const baseSlug = input.slug?.trim()
    ? normalizeSlug(input.slug)
    : normalizeSlug(`${clientCompany}-${title.split(/\s+/).slice(0, 3).join("-")}`);
  const slug = stmts.hasSlug.get(baseSlug) ? `${baseSlug}-${randomUUID().slice(0, 4)}` : baseSlug;
  const taxBps = validateTaxBps(input.taxBps ?? 0);
  const depositPercent = validateDepositPercent(input.depositPercent ?? 50);
  const currency = input.currency && VALID_CURRENCIES.has(input.currency.toUpperCase()) ? input.currency.toUpperCase() : "USD";

  const blocks = input.blocks ? sanitizeBlocks(input.blocks) : [
    { id: "blk_exec", type: "summary" as const, eyebrow: "01 / EXECUTIVE SUMMARY", heading: `Scope & partnership overview for ${clientCompany}.`, body: "Outline the core business objective, strategic framing, and why your studio is uniquely positioned to deliver this engagement." },
    { id: "blk_deliverables", type: "deliverables" as const, eyebrow: "02 / DELIVERABLES", heading: "Concrete outcomes with weekly checkpoints.", body: "Key artifacts shipped during this engagement:", bullets: ["Discovery & architecture specification", "Design system & production implementation", "Launch readiness & team handoff"] },
    { id: "blk_terms", type: "terms" as const, eyebrow: "03 / TERMS", heading: "Simple milestone billing and full IP transfer.", body: `A ${depositPercent}% acceptance deposit initiates the engagement. The remaining balance is due upon final delivery. All intellectual property transfers upon final payment.` },
  ];
  const pricingItems = input.pricingItems ? sanitizePricingItems(input.pricingItems) : [
    { id: "item_core_scope", name: "Core Engagement Scope", description: "Primary discovery, design, and engineering deliverables.", unitPriceCents: 1_000_000, billingCycle: "one_time" as const, isOptional: false, selectedByDefault: true, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false },
    { id: "item_optional_addon", name: "Optional Priority Sprint Add-on", description: "Accelerated turnaround or secondary deliverable package.", unitPriceCents: 250_000, billingCycle: "one_time" as const, isOptional: true, selectedByDefault: false, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false },
  ];

  stmts.insertProposal.run({
    id, slug, title,
    subtitle: sanitizePlainText(input.subtitle ?? `Prepared for ${clientCompany}`, 240, "subtitle"),
    agency_name: sanitizePlainText(input.agencyName ?? "Studio North", 120, "agencyName"),
    agency_email: input.agencyEmail?.trim() ? validateEmail(input.agencyEmail, "agencyEmail") : "",
    agency_website: assertSafeUrl(input.agencyWebsite ?? "", "agencyWebsite"),
    client_name: clientName, client_company: clientCompany,
    client_email: input.clientEmail?.trim() ? validateEmail(input.clientEmail, "clientEmail") : "",
    cover_accent: input.coverAccent && VALID_ACCENTS.has(input.coverAccent) ? input.coverAccent : "veridian",
    currency, tax_bps: taxBps, deposit_percent: depositPercent,
    valid_until: input.validUntil === null ? null : input.validUntil !== undefined ? validateIsoDate(input.validUntil, "validUntil") : new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10),
    status: input.status === "sent" ? "sent" : "draft",
    blocks_json: JSON.stringify(blocks),
    pricing_items_json: JSON.stringify(pricingItems),
    estimated_total_cents: calculateProposalTotals(pricingItems, undefined, taxBps, depositPercent, currency).totalCents,
    created_at: now, updated_at: now,
  });

  return getProposalById(id)!;
}

export interface UpdateProposalInput extends Partial<Omit<CreateProposalInput, "status">> {
  status?: "draft" | "sent" | "viewed";
}

export function updateProposal(id: string, input: UpdateProposalInput): Proposal {
  const db = getDb();
  const stmts = getStmts(db);
  return db.transaction((): Proposal => {
    const cur = getProposalById(id);
    if (!cur) throw new DomainError("Proposal not found.", 404);
    if (cur.status === "signed" || cur.status === "paid" || cur.receipt) {
      throw new DomainError("This proposal has already been signed and is cryptographically locked against edits.", 409);
    }
    const nextSlug = input.slug !== undefined ? normalizeSlug(input.slug) : cur.slug;
    if (nextSlug !== cur.slug && stmts.hasOtherSlug.get(nextSlug, id)) {
      throw new DomainError(`Slug "${nextSlug}" is already in use.`, 409);
    }
    const title = input.title !== undefined ? sanitizePlainText(input.title, 180, "title") : cur.title;
    if (!title) throw new DomainError("Proposal title cannot be empty.");

    let status: ProposalStatus = cur.status;
    if (input.status !== undefined) {
      if (input.status !== "draft" && input.status !== "sent" && input.status !== "viewed") {
        throw new DomainError("Status cannot be set directly to signed or paid via editor; use client acceptance & checkout.", 400);
      }
      status = input.status;
    }

    const currency = input.currency && VALID_CURRENCIES.has(input.currency.toUpperCase()) ? input.currency.toUpperCase() : cur.currency;
    const taxBps = input.taxBps !== undefined ? validateTaxBps(input.taxBps) : cur.taxBps;
    const depositPercent = input.depositPercent !== undefined ? validateDepositPercent(input.depositPercent) : cur.depositPercent;
    const blocks = input.blocks !== undefined ? sanitizeBlocks(input.blocks) : cur.blocks;
    const pricingItems = input.pricingItems !== undefined ? sanitizePricingItems(input.pricingItems) : cur.pricingItems;

    const info = stmts.updateProposalAtomic.run({
      id, slug: nextSlug, title,
      subtitle: input.subtitle !== undefined ? sanitizePlainText(input.subtitle, 240, "subtitle") : cur.subtitle,
      agency_name: input.agencyName !== undefined ? sanitizePlainText(input.agencyName, 120, "agencyName") : cur.agencyName,
      agency_email: input.agencyEmail !== undefined ? (input.agencyEmail.trim() ? validateEmail(input.agencyEmail, "agencyEmail") : "") : cur.agencyEmail,
      agency_website: input.agencyWebsite !== undefined ? assertSafeUrl(input.agencyWebsite, "agencyWebsite") : cur.agencyWebsite,
      client_name: input.clientName !== undefined ? sanitizePlainText(input.clientName, 120, "clientName") : cur.clientName,
      client_company: input.clientCompany !== undefined ? sanitizePlainText(input.clientCompany, 120, "clientCompany") : cur.clientCompany,
      client_email: input.clientEmail !== undefined ? (input.clientEmail.trim() ? validateEmail(input.clientEmail, "clientEmail") : "") : cur.clientEmail,
      cover_accent: input.coverAccent && VALID_ACCENTS.has(input.coverAccent) ? input.coverAccent : cur.coverAccent,
      currency, tax_bps: taxBps, deposit_percent: depositPercent,
      valid_until: input.validUntil !== undefined ? validateIsoDate(input.validUntil, "validUntil") : cur.validUntil,
      status, blocks_json: JSON.stringify(blocks), pricing_items_json: JSON.stringify(pricingItems),
      estimated_total_cents: calculateProposalTotals(pricingItems, undefined, taxBps, depositPercent, currency).totalCents,
      updated_at: new Date().toISOString(),
    });
    if (info.changes === 0) throw new DomainError("This proposal has already been signed and is cryptographically locked against edits.", 409);
    return getProposalById(id)!;
  }).immediate();
}

export function deleteProposal(id: string): void {
  const db = getDb();
  const stmts = getStmts(db);
  db.transaction(() => {
    const cur = getProposalById(id);
    if (!cur) throw new DomainError("Proposal not found.", 404);
    if (cur.status === "signed" || cur.status === "paid" || cur.receipt || stmts.deleteProposalAtomic.run(id, id).changes === 0) {
      throw new DomainError("Signed or paid proposals cannot be deleted to preserve the immutable acceptance receipt.", 409);
    }
  }).immediate();
}

export function recordProposalView(slug: string, meta: { userAgent: string; ipAddress: string }) {
  return getStmts(getDb()).recordViewTx(
    slug,
    new Date().toISOString(),
    sanitizePlainText(meta.userAgent || "Unknown client", 180, "userAgent"),
    `ip_${sha256Hex(meta.ipAddress || "local").slice(0, 10)}`
  );
}

export interface AcceptProposalInput {
  signerName: string; signerEmail: string; signerTitle?: string; signerCompany?: string;
  signatureType: SignatureType; signatureData: string; acceptedTerms: boolean;
  selections: ItemSelectionInput[]; expectedTotalCents?: number; expectedDepositCents?: number;
  ipAddress: string; userAgent: string;
}

export function acceptProposal(slug: string, input: AcceptProposalInput): AcceptanceReceipt {
  const db = getDb();
  const stmts = getStmts(db);
  if (!input.acceptedTerms) throw new DomainError("You must confirm acceptance of the proposal terms before signing.", 400);

  const signerName = sanitizePlainText(input.signerName, 140, "signerName");
  if (signerName.length < 2) throw new DomainError("Full legal name is required.", 400);
  const signerEmail = validateEmail(input.signerEmail, "signerEmail");
  const signerTitle = sanitizePlainText(input.signerTitle ?? "", 120, "signerTitle");
  const signerCompany = sanitizePlainText(input.signerCompany ?? "", 120, "signerCompany");
  const signatureData = validateSignaturePayload(input.signatureType, input.signatureData);
  const ipAddress = sanitizePlainText(input.ipAddress || "127.0.0.1", 80, "ipAddress");
  const userAgent = sanitizePlainText(input.userAgent || "Unknown", 300, "userAgent");

  try {
    return db.transaction((): AcceptanceReceipt => {
      const proposal = getProposalBySlug(slug);
      if (!proposal) throw new DomainError("Proposal not found.", 404);
      if (proposal.status === "signed" || proposal.status === "paid" || proposal.receipt) {
        throw new DomainError("Proposal has already been signed and locked. Re-signing is not permitted.", 409);
      }
      const nowDate = new Date();
      if (isProposalExpired(proposal.validUntil, nowDate)) {
        throw new DomainError(`This proposal expired on ${proposal.validUntil} and can no longer be signed.`, 410);
      }

      const computed = calculateProposalTotals(proposal.pricingItems, input.selections, proposal.taxBps, proposal.depositPercent, proposal.currency);
      if (input.expectedTotalCents !== undefined && input.expectedTotalCents !== computed.totalCents) {
        throw new DomainError(`Submitted total (${input.expectedTotalCents}) does not match authoritative server total (${computed.totalCents}).`, 409);
      }
      if (input.expectedDepositCents !== undefined && input.expectedDepositCents !== computed.depositCents) {
        throw new DomainError(`Submitted deposit (${input.expectedDepositCents}) does not match authoritative server deposit (${computed.depositCents}).`, 409);
      }

      const acceptedAt = nowDate.toISOString();
      if (stmts.lockProposalForSign.run(acceptedAt, proposal.id).changes !== 1) {
        throw new DomainError("Proposal has already been signed and locked. Re-signing is not permitted.", 409);
      }

      const resolvedCompany = signerCompany || proposal.clientCompany;
      const { signatureSha256, canonicalPayload, receiptHash } = buildCanonicalReceipt({
        proposalId: proposal.id, proposalSlug: proposal.slug, proposalTitle: proposal.title,
        pricing: computed, signerName, signerEmail, signerTitle, signerCompany: resolvedCompany,
        signatureType: input.signatureType, signatureData, acceptedAt, ipAddress, userAgent,
      });

      const receiptId = `rcpt_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
      stmts.insertReceipt.run({
        id: receiptId, proposal_id: proposal.id, proposal_slug: proposal.slug, proposal_title: proposal.title,
        currency: computed.currency, signer_name: signerName, signer_email: signerEmail,
        signer_title: signerTitle, signer_company: resolvedCompany,
        signature_type: input.signatureType, signature_data: signatureData, signature_sha256: signatureSha256,
        selected_items_json: JSON.stringify(computed.selectedItems),
        one_time_subtotal_cents: computed.oneTimeSubtotalCents, monthly_subtotal_cents: computed.monthlySubtotalCents,
        subtotal_cents: computed.subtotalCents, tax_bps: computed.taxBps, tax_cents: computed.taxCents,
        total_cents: computed.totalCents, deposit_percent: computed.depositPercent,
        deposit_cents: computed.depositCents, balance_due_later_cents: computed.balanceDueLaterCents,
        accepted_at: acceptedAt, ip_address: ipAddress, user_agent: userAgent,
        canonical_payload: canonicalPayload, receipt_hash: receiptHash,
      });

      return mapReceipt(stmts.getReceiptById.get(receiptId) as ReceiptRow);
    }).immediate();
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && String((err as { code: string }).code).startsWith("SQLITE_CONSTRAINT")) {
      throw new DomainError("Proposal has already been signed and locked. Re-signing is not permitted.", 409);
    }
    throw err;
  }
}

export async function createDepositCheckoutForProposal(slug: string, baseUrl: string): Promise<CheckoutSessionRecord> {
  const stmts = getStmts(getDb());
  const proposal = getProposalBySlug(slug);
  if (!proposal) throw new DomainError("Proposal not found.", 404);
  if (!proposal.receipt) throw new DomainError("Proposal must be signed before initiating deposit checkout.", 409);
  if (proposal.status === "paid" || proposal.receipt.paidAt) throw new DomainError("Deposit for this proposal has already been paid.", 409);
  if (proposal.receipt.depositCents <= 0) throw new DomainError("No deposit is due on this proposal.", 400);

  const id = `chk_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const created = await createStripeDepositSession({ proposal, receipt: proposal.receipt, sessionRecordId: id, baseUrl });
  stmts.insertCheckout.run(id, proposal.id, proposal.receipt.id, created.provider, created.externalSessionId, proposal.receipt.depositCents, proposal.receipt.currency, created.checkoutUrl, new Date().toISOString());
  return mapCheckout(stmts.getCheckoutById.get(id) as CheckoutRow);
}

export function getCheckoutSessionById(sessionId: string): CheckoutSessionRecord | null {
  const row = getStmts(getDb()).getCheckoutById.get(sessionId) as CheckoutRow | undefined;
  return row ? mapCheckout(row) : null;
}

export interface StripeCheckoutEventPayload {
  id: string;
  type: string;
  data?: { object?: { id?: string; payment_intent?: string | null; amount_total?: number | null; currency?: string | null; metadata?: Record<string, string | undefined> } };
}

export function processStripeWebhookEvent(
  event: StripeCheckoutEventPayload,
  provider: "stripe" | "simulator" = "stripe"
): { processed: boolean; duplicate: boolean; proposalId?: string } {
  if (!event || typeof event.id !== "string" || !event.id.trim()) throw new DomainError("Webhook event missing valid id.", 400);
  if (typeof event.type !== "string" || !event.type.trim()) throw new DomainError("Webhook event missing valid type.", 400);

  const db = getDb();
  const stmts = getStmts(db);
  if (stmts.hasWebhookEvent.get(event.id)) return { processed: false, duplicate: true };

  const now = new Date().toISOString();
  const payloadHash = sha256Hex(JSON.stringify(event));

  return db.transaction(() => {
    if (stmts.insertWebhookIgnore.run(event.id, event.type, provider, now, payloadHash).changes === 0) {
      return { processed: false, duplicate: true };
    }
    if (event.type !== "checkout.session.completed") return { processed: true, duplicate: false };

    const obj = event.data?.object;
    const extId = obj?.id;
    let proposalId = obj?.metadata?.proposalId;
    if (!proposalId && extId) {
      proposalId = (stmts.getProposalByExternalSession.get(extId) as { proposal_id: string } | undefined)?.proposal_id;
    }
    if (!proposalId) return { processed: true, duplicate: false };

    const receipt = stmts.getReceiptByProposalId.get(proposalId) as ReceiptRow | undefined;
    if (!receipt) return { processed: true, duplicate: false };

    let amount = receipt.deposit_cents;
    if (obj?.amount_total !== undefined && obj?.amount_total !== null) {
      if (typeof obj.amount_total !== "number" || !Number.isSafeInteger(obj.amount_total) || obj.amount_total < receipt.deposit_cents) {
        throw new DomainError(`Paid amount (${String(obj.amount_total)}) is invalid or less than required deposit (${receipt.deposit_cents}).`, 400);
      }
      amount = obj.amount_total;
    }
    if (typeof obj?.currency === "string" && obj.currency.trim() && obj.currency.trim().toUpperCase() !== receipt.currency.toUpperCase()) {
      throw new DomainError(`Paid currency (${obj.currency}) does not match proposal currency (${receipt.currency}).`, 400);
    }

    const ref = (typeof obj?.payment_intent === "string" && obj.payment_intent) || extId || event.id;
    stmts.markReceiptPaid.run(now, provider, ref, amount, proposalId);
    stmts.markProposalPaid.run(now, proposalId);
    if (extId) stmts.markCheckoutCompleted.run(now, extId);
    return { processed: true, duplicate: false, proposalId };
  }).immediate();
}

export function completeSimulatedCheckout(slug: string, sessionId: string) {
  const stmts = getStmts(getDb());
  const proposal = getProposalBySlug(slug);
  if (!proposal || !proposal.receipt) throw new DomainError("Signed proposal not found.", 404);
  const session = getCheckoutSessionById(sessionId);
  if (!session || session.proposalId !== proposal.id) throw new DomainError("Checkout session not found for this proposal.", 404);
  if (session.provider !== "simulator" || isStripeConfigured() || stmts.hasLiveStripeSession.get(proposal.id)) {
    throw new DomainError("Cannot simulate payment for a live Stripe checkout session.", 403);
  }
  const result = processStripeWebhookEvent({
    id: `evt_sim_${session.id}`,
    type: "checkout.session.completed",
    data: { object: { id: session.externalSessionId, payment_intent: `pi_sim_${session.id.slice(-8)}`, amount_total: session.amountCents, currency: session.currency.toLowerCase(), metadata: { proposalId: proposal.id, proposalSlug: proposal.slug, receiptId: proposal.receipt.id, sessionRecordId: session.id } } },
  }, "simulator");
  return { receipt: getProposalBySlug(slug)!.receipt!, duplicate: result.duplicate };
}

export function getDashboardMetrics(): DashboardMetrics {
  const stmts = getStmts(getDb());
  const uncomputed = stmts.getUncomputedProposals.all() as Array<{ id: string; pricing_items_json: string; tax_bps: number; deposit_percent: number; currency: string }>;
  if (uncomputed.length > 0) {
    stmts.backfillEstimatedTx(uncomputed.map((row) => ({
      id: row.id,
      est: calculateProposalTotals(JSON.parse(row.pricing_items_json) as PricingItem[], undefined, row.tax_bps, row.deposit_percent, row.currency).totalCents,
    })));
  }
  const r = stmts.getRollup.get() as RollupRow;
  const sentOrBeyond = r.total_proposals - r.draft_count;
  return {
    totalProposals: r.total_proposals,
    pipelineValueCents: r.pipeline_value_cents,
    signedValueCents: r.signed_value_cents,
    depositsCollectedCents: r.deposits_collected_cents,
    acceptanceRatePercent: sentOrBeyond > 0 ? Math.round(((r.signed_count + r.paid_count) / sentOrBeyond) * 100) : 0,
    totalViews: r.total_views,
    statusCounts: { draft: r.draft_count, sent: r.sent_count, viewed: r.viewed_count, signed: r.signed_count, paid: r.paid_count },
    recentViews: stmts.getRecentViews.all() as DashboardMetrics["recentViews"],
  };
}

export const isDomainOrValidationError = (err: unknown): err is DomainError | PricingValidationError | SecurityValidationError =>
  err instanceof DomainError || err instanceof PricingValidationError || err instanceof SecurityValidationError;

export function jsonError(err: unknown, fallback: string) {
  if (isDomainOrValidationError(err)) return NextResponse.json({ error: err.message }, { status: err.statusCode });
  return NextResponse.json({ error: err instanceof Error ? err.message : fallback }, { status: 500 });
}
