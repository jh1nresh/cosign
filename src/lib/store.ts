import { randomUUID } from "crypto";
import { getDb } from "./db";
import {
  AcceptanceReceipt,
  CheckoutSessionRecord,
  ContentBlock,
  CoverAccent,
  DashboardMetrics,
  ItemSelectionInput,
  PricingItem,
  Proposal,
  ProposalStatus,
  SignatureType,
} from "./types";
import {
  calculateProposalTotals,
  PricingValidationError,
  validateDepositPercent,
  validatePricingItem,
  validateTaxBps,
} from "./pricing";
import { buildCanonicalReceipt, sha256Hex } from "./crypto";
import {
  assertSafeUrl,
  normalizeSlug,
  sanitizePlainText,
  SecurityValidationError,
  validateEmail,
  validateSignaturePayload,
} from "./sanitize";
import { createStripeDepositSession } from "./stripe";

export class DomainError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "DomainError";
    this.statusCode = statusCode;
  }
}

const VALID_ACCENTS = new Set<CoverAccent>([
  "veridian",
  "obsidian",
  "terracotta",
  "cobalt",
  "espresso",
]);

const VALID_BLOCK_TYPES = new Set([
  "summary",
  "deliverables",
  "timeline",
  "testimonial",
  "terms",
  "note",
]);

const VALID_CURRENCIES = new Set(["USD", "EUR", "GBP"]);

interface ProposalRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  agency_name: string;
  agency_email: string;
  agency_website: string;
  client_name: string;
  client_company: string;
  client_email: string;
  cover_accent: CoverAccent;
  currency: string;
  tax_bps: number;
  deposit_percent: number;
  valid_until: string | null;
  status: ProposalStatus;
  blocks_json: string;
  pricing_items_json: string;
  view_count: number;
  last_viewed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ReceiptRow {
  id: string;
  proposal_id: string;
  proposal_slug: string;
  proposal_title: string;
  currency: string;
  signer_name: string;
  signer_email: string;
  signer_title: string;
  signer_company: string;
  signature_type: SignatureType;
  signature_data: string;
  signature_sha256: string;
  selected_items_json: string;
  one_time_subtotal_cents: number;
  monthly_subtotal_cents: number;
  subtotal_cents: number;
  tax_bps: number;
  tax_cents: number;
  total_cents: number;
  deposit_percent: number;
  deposit_cents: number;
  balance_due_later_cents: number;
  accepted_at: string;
  ip_address: string;
  user_agent: string;
  canonical_payload: string;
  receipt_hash: string;
  paid_at: string | null;
  payment_provider: "stripe" | "simulator" | null;
  payment_reference: string | null;
  paid_amount_cents: number | null;
}

interface CheckoutRow {
  id: string;
  proposal_id: string;
  receipt_id: string;
  provider: "stripe" | "simulator";
  external_session_id: string;
  amount_cents: number;
  currency: string;
  status: "open" | "completed" | "expired";
  checkout_url: string;
  created_at: string;
  completed_at: string | null;
}

function mapReceiptRow(row: ReceiptRow): AcceptanceReceipt {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    proposalSlug: row.proposal_slug,
    proposalTitle: row.proposal_title,
    currency: row.currency,
    signerName: row.signer_name,
    signerEmail: row.signer_email,
    signerTitle: row.signer_title,
    signerCompany: row.signer_company,
    signatureType: row.signature_type,
    signatureData: row.signature_data,
    signatureSha256: row.signature_sha256,
    selectedItems: JSON.parse(row.selected_items_json),
    oneTimeSubtotalCents: row.one_time_subtotal_cents,
    monthlySubtotalCents: row.monthly_subtotal_cents,
    subtotalCents: row.subtotal_cents,
    taxBps: row.tax_bps,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    depositPercent: row.deposit_percent,
    depositCents: row.deposit_cents,
    balanceDueLaterCents: row.balance_due_later_cents,
    acceptedAt: row.accepted_at,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    canonicalPayload: row.canonical_payload,
    receiptHash: row.receipt_hash,
    paidAt: row.paid_at,
    paymentProvider: row.payment_provider,
    paymentReference: row.payment_reference,
    paidAmountCents: row.paid_amount_cents,
  };
}

function mapProposalRow(row: ProposalRow, receipt: AcceptanceReceipt | null): Proposal {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    agencyName: row.agency_name,
    agencyEmail: row.agency_email,
    agencyWebsite: row.agency_website,
    clientName: row.client_name,
    clientCompany: row.client_company,
    clientEmail: row.client_email,
    coverAccent: row.cover_accent,
    currency: row.currency,
    taxBps: row.tax_bps,
    depositPercent: row.deposit_percent,
    validUntil: row.valid_until,
    status: row.status,
    blocks: JSON.parse(row.blocks_json),
    pricingItems: JSON.parse(row.pricing_items_json),
    viewCount: row.view_count,
    lastViewedAt: row.last_viewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    receipt,
  };
}

function mapCheckoutRow(row: CheckoutRow): CheckoutSessionRecord {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    receiptId: row.receipt_id,
    provider: row.provider,
    externalSessionId: row.external_session_id,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    checkoutUrl: row.checkout_url,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  };
}

function validateAndSanitizeBlocks(rawBlocks: unknown): ContentBlock[] {
  if (!Array.isArray(rawBlocks)) {
    throw new DomainError("blocks must be an array.");
  }
  if (rawBlocks.length > 30) {
    throw new DomainError("A proposal may contain at most 30 content blocks.");
  }
  return rawBlocks.map((raw, idx) => {
    if (!raw || typeof raw !== "object") {
      throw new DomainError(`Invalid block at index ${idx}.`);
    }
    const b = raw as Record<string, unknown>;
    const type = typeof b.type === "string" && VALID_BLOCK_TYPES.has(b.type) ? b.type : "note";
    const id =
      typeof b.id === "string" && b.id.trim()
        ? sanitizePlainText(b.id, 64, "block.id")
        : `blk_${randomUUID().slice(0, 8)}`;
    const eyebrow = sanitizePlainText(b.eyebrow ?? "", 80, "block.eyebrow");
    const heading = sanitizePlainText(b.heading ?? "", 200, "block.heading");
    const body = sanitizePlainText(b.body ?? "", 8000, "block.body");

    let bullets: string[] | undefined;
    if (Array.isArray(b.bullets)) {
      bullets = b.bullets
        .slice(0, 20)
        .map((item, j) => sanitizePlainText(item, 400, `block.bullets[${j}]`))
        .filter(Boolean);
    }

    const linkLabel =
      typeof b.linkLabel === "string" && b.linkLabel.trim()
        ? sanitizePlainText(b.linkLabel, 120, "block.linkLabel")
        : undefined;
    const linkUrl =
      typeof b.linkUrl === "string" && b.linkUrl.trim()
        ? assertSafeUrl(b.linkUrl, `blocks[${idx}].linkUrl`)
        : undefined;

    return {
      id,
      type: type as ContentBlock["type"],
      eyebrow,
      heading,
      body,
      ...(bullets && bullets.length > 0 ? { bullets } : {}),
      ...(linkLabel ? { linkLabel } : {}),
      ...(linkUrl ? { linkUrl } : {}),
    };
  });
}

function validateAndSanitizePricingItems(rawItems: unknown): PricingItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new DomainError("pricingItems must be a non-empty array.");
  }
  if (rawItems.length > 50) {
    throw new DomainError("A proposal may contain at most 50 pricing items.");
  }
  const seenIds = new Set<string>();
  return rawItems.map((raw, idx) => {
    if (!raw || typeof raw !== "object") {
      throw new DomainError(`Invalid pricing item at index ${idx}.`);
    }
    const r = raw as Record<string, unknown>;
    const id =
      typeof r.id === "string" && r.id.trim()
        ? sanitizePlainText(r.id, 64, `pricingItems[${idx}].id`)
        : `item_${randomUUID().slice(0, 8)}`;
    if (seenIds.has(id)) {
      throw new DomainError(`Duplicate pricing item id: ${id}`);
    }
    seenIds.add(id);

    const item: PricingItem = {
      id,
      name: sanitizePlainText(r.name ?? "", 160, `pricingItems[${idx}].name`),
      description: sanitizePlainText(r.description ?? "", 600, `pricingItems[${idx}].description`),
      unitPriceCents: Number(r.unitPriceCents),
      billingCycle: r.billingCycle === "monthly" ? "monthly" : "one_time",
      isOptional: Boolean(r.isOptional),
      selectedByDefault: r.isOptional ? Boolean(r.selectedByDefault) : true,
      quantity: Number(r.quantity ?? 1),
      minQty: Number(r.minQty ?? 1),
      maxQty: Number(r.maxQty ?? 1),
      allowQuantityChange: Boolean(r.allowQuantityChange),
    };
    if (!item.name) {
      throw new DomainError(`Pricing item at index ${idx} requires a name.`);
    }
    return validatePricingItem(item);
  });
}

export function listProposals(): Proposal[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM proposals ORDER BY updated_at DESC")
    .all() as ProposalRow[];
  const receiptRows = db
    .prepare("SELECT * FROM acceptance_receipts")
    .all() as ReceiptRow[];
  const receiptByProposal = new Map<string, AcceptanceReceipt>();
  for (const r of receiptRows) {
    receiptByProposal.set(r.proposal_id, mapReceiptRow(r));
  }
  return rows.map((row) => mapProposalRow(row, receiptByProposal.get(row.id) ?? null));
}

export function getProposalById(id: string): Proposal | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM proposals WHERE id = ?").get(id) as ProposalRow | undefined;
  if (!row) return null;
  const receiptRow = db
    .prepare("SELECT * FROM acceptance_receipts WHERE proposal_id = ?")
    .get(row.id) as ReceiptRow | undefined;
  return mapProposalRow(row, receiptRow ? mapReceiptRow(receiptRow) : null);
}

export function getProposalBySlug(slug: string): Proposal | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM proposals WHERE slug = ?")
    .get(slug) as ProposalRow | undefined;
  if (!row) return null;
  const receiptRow = db
    .prepare("SELECT * FROM acceptance_receipts WHERE proposal_id = ?")
    .get(row.id) as ReceiptRow | undefined;
  return mapProposalRow(row, receiptRow ? mapReceiptRow(receiptRow) : null);
}

export interface CreateProposalInput {
  slug?: string;
  title: string;
  subtitle?: string;
  agencyName?: string;
  agencyEmail?: string;
  agencyWebsite?: string;
  clientName: string;
  clientCompany: string;
  clientEmail?: string;
  coverAccent?: CoverAccent;
  currency?: string;
  taxBps?: number;
  depositPercent?: number;
  validUntil?: string | null;
  status?: "draft" | "sent";
  blocks?: ContentBlock[];
  pricingItems?: PricingItem[];
}

export function createProposal(input: CreateProposalInput): Proposal {
  const db = getDb();
  const now = new Date().toISOString();
  const id = `prop_${randomUUID().replace(/-/g, "").slice(0, 12)}`;

  const title = sanitizePlainText(input.title, 180, "title");
  if (!title) throw new DomainError("Proposal title is required.");

  const clientName = sanitizePlainText(input.clientName, 120, "clientName");
  const clientCompany = sanitizePlainText(input.clientCompany, 120, "clientCompany");
  if (!clientName || !clientCompany) {
    throw new DomainError("Client name and company are required.");
  }

  const baseSlug = input.slug?.trim()
    ? normalizeSlug(input.slug)
    : normalizeSlug(`${clientCompany}-${title.split(/\s+/).slice(0, 3).join("-")}`);

  // Ensure slug uniqueness
  let slug = baseSlug;
  const exists = db.prepare("SELECT id FROM proposals WHERE slug = ?").get(slug);
  if (exists) {
    slug = `${baseSlug}-${randomUUID().slice(0, 4)}`;
  }

  const agencyWebsite = assertSafeUrl(input.agencyWebsite ?? "", "agencyWebsite");
  const agencyEmail = input.agencyEmail?.trim()
    ? validateEmail(input.agencyEmail, "agencyEmail")
    : "";
  const clientEmail = input.clientEmail?.trim()
    ? validateEmail(input.clientEmail, "clientEmail")
    : "";

  const coverAccent: CoverAccent =
    input.coverAccent && VALID_ACCENTS.has(input.coverAccent)
      ? input.coverAccent
      : "veridian";
  const currency =
    input.currency && VALID_CURRENCIES.has(input.currency.toUpperCase())
      ? input.currency.toUpperCase()
      : "USD";

  const taxBps = validateTaxBps(input.taxBps ?? 0);
  const depositPercent = validateDepositPercent(input.depositPercent ?? 50);

  const defaultBlocks: ContentBlock[] = [
    {
      id: "blk_exec",
      type: "summary",
      eyebrow: "01 / EXECUTIVE SUMMARY",
      heading: `Scope & partnership overview for ${clientCompany}.`,
      body: "Outline the core business objective, strategic framing, and why your studio is uniquely positioned to deliver this engagement.",
    },
    {
      id: "blk_deliverables",
      type: "deliverables",
      eyebrow: "02 / DELIVERABLES",
      heading: "Concrete outcomes with weekly checkpoints.",
      body: "Key artifacts shipped during this engagement:",
      bullets: [
        "Discovery & architecture specification",
        "Design system & production implementation",
        "Launch readiness & team handoff",
      ],
    },
    {
      id: "blk_terms",
      type: "terms",
      eyebrow: "03 / TERMS",
      heading: "Simple milestone billing and full IP transfer.",
      body: `A ${depositPercent}% acceptance deposit initiates the engagement. The remaining balance is due upon final delivery. All intellectual property transfers upon final payment.`,
    },
  ];

  const defaultItems: PricingItem[] = [
    {
      id: "item_core_scope",
      name: "Core Engagement Scope",
      description: "Primary discovery, design, and engineering deliverables.",
      unitPriceCents: 1_000_000, // $10,000
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
    {
      id: "item_optional_addon",
      name: "Optional Priority Sprint Add-on",
      description: "Accelerated turnaround or secondary deliverable package.",
      unitPriceCents: 250_000, // $2,500
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: false,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    },
  ];

  const blocks = input.blocks ? validateAndSanitizeBlocks(input.blocks) : defaultBlocks;
  const pricingItems = input.pricingItems
    ? validateAndSanitizePricingItems(input.pricingItems)
    : defaultItems;

  const status: ProposalStatus = input.status === "sent" ? "sent" : "draft";
  const validUntil = input.validUntil
    ? sanitizePlainText(input.validUntil, 20, "validUntil")
    : new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);

  db.prepare(`
    INSERT INTO proposals (
      id, slug, title, subtitle, agency_name, agency_email, agency_website,
      client_name, client_company, client_email, cover_accent, currency,
      tax_bps, deposit_percent, valid_until, status, blocks_json, pricing_items_json,
      view_count, last_viewed_at, created_at, updated_at
    ) VALUES (
      @id, @slug, @title, @subtitle, @agency_name, @agency_email, @agency_website,
      @client_name, @client_company, @client_email, @cover_accent, @currency,
      @tax_bps, @deposit_percent, @valid_until, @status, @blocks_json, @pricing_items_json,
      0, NULL, @created_at, @updated_at
    )
  `).run({
    id,
    slug,
    title,
    subtitle: sanitizePlainText(input.subtitle ?? `Prepared for ${clientCompany}`, 240, "subtitle"),
    agency_name: sanitizePlainText(input.agencyName ?? "Studio North", 120, "agencyName"),
    agency_email: agencyEmail,
    agency_website: agencyWebsite,
    client_name: clientName,
    client_company: clientCompany,
    client_email: clientEmail,
    cover_accent: coverAccent,
    currency,
    tax_bps: taxBps,
    deposit_percent: depositPercent,
    valid_until: validUntil,
    status,
    blocks_json: JSON.stringify(blocks),
    pricing_items_json: JSON.stringify(pricingItems),
    created_at: now,
    updated_at: now,
  });

  return getProposalById(id)!;
}

export interface UpdateProposalInput {
  slug?: string;
  title?: string;
  subtitle?: string;
  agencyName?: string;
  agencyEmail?: string;
  agencyWebsite?: string;
  clientName?: string;
  clientCompany?: string;
  clientEmail?: string;
  coverAccent?: CoverAccent;
  currency?: string;
  taxBps?: number;
  depositPercent?: number;
  validUntil?: string | null;
  status?: "draft" | "sent" | "viewed";
  blocks?: ContentBlock[];
  pricingItems?: PricingItem[];
}

/**
 * Updates an unsigned proposal.
 * IMMUTABILITY INVARIANT: Rejects ANY mutation with 409 Conflict once a proposal is signed or paid.
 */
export function updateProposal(id: string, input: UpdateProposalInput): Proposal {
  const db = getDb();
  const existing = getProposalById(id);
  if (!existing) {
    throw new DomainError("Proposal not found.", 404);
  }
  if (existing.status === "signed" || existing.status === "paid" || existing.receipt) {
    throw new DomainError(
      "This proposal has already been signed and is cryptographically locked against edits.",
      409
    );
  }

  const nextSlug =
    input.slug !== undefined ? normalizeSlug(input.slug) : existing.slug;
  if (nextSlug !== existing.slug) {
    const conflict = db
      .prepare("SELECT id FROM proposals WHERE slug = ? AND id != ?")
      .get(nextSlug, id);
    if (conflict) {
      throw new DomainError(`Slug "${nextSlug}" is already in use.`, 409);
    }
  }

  const title =
    input.title !== undefined
      ? sanitizePlainText(input.title, 180, "title")
      : existing.title;
  if (!title) throw new DomainError("Proposal title cannot be empty.");

  const subtitle =
    input.subtitle !== undefined
      ? sanitizePlainText(input.subtitle, 240, "subtitle")
      : existing.subtitle;
  const agencyName =
    input.agencyName !== undefined
      ? sanitizePlainText(input.agencyName, 120, "agencyName")
      : existing.agencyName;
  const agencyEmail =
    input.agencyEmail !== undefined
      ? input.agencyEmail.trim()
        ? validateEmail(input.agencyEmail, "agencyEmail")
        : ""
      : existing.agencyEmail;
  const agencyWebsite =
    input.agencyWebsite !== undefined
      ? assertSafeUrl(input.agencyWebsite, "agencyWebsite")
      : existing.agencyWebsite;
  const clientName =
    input.clientName !== undefined
      ? sanitizePlainText(input.clientName, 120, "clientName")
      : existing.clientName;
  const clientCompany =
    input.clientCompany !== undefined
      ? sanitizePlainText(input.clientCompany, 120, "clientCompany")
      : existing.clientCompany;
  const clientEmail =
    input.clientEmail !== undefined
      ? input.clientEmail.trim()
        ? validateEmail(input.clientEmail, "clientEmail")
        : ""
      : existing.clientEmail;

  const coverAccent: CoverAccent =
    input.coverAccent && VALID_ACCENTS.has(input.coverAccent)
      ? input.coverAccent
      : existing.coverAccent;
  const currency =
    input.currency && VALID_CURRENCIES.has(input.currency.toUpperCase())
      ? input.currency.toUpperCase()
      : existing.currency;
  const taxBps =
    input.taxBps !== undefined ? validateTaxBps(input.taxBps) : existing.taxBps;
  const depositPercent =
    input.depositPercent !== undefined
      ? validateDepositPercent(input.depositPercent)
      : existing.depositPercent;
  const validUntil =
    input.validUntil !== undefined
      ? input.validUntil
        ? sanitizePlainText(input.validUntil, 20, "validUntil")
        : null
      : existing.validUntil;

  // Never allow admin update endpoint to forge 'signed' or 'paid' statuses directly
  let status: ProposalStatus = existing.status;
  if (input.status !== undefined) {
    if (input.status === "draft" || input.status === "sent" || input.status === "viewed") {
      status = input.status;
    } else {
      throw new DomainError(
        "Status cannot be set directly to signed or paid via editor; use client acceptance & checkout.",
        400
      );
    }
  }

  const blocks =
    input.blocks !== undefined
      ? validateAndSanitizeBlocks(input.blocks)
      : existing.blocks;
  const pricingItems =
    input.pricingItems !== undefined
      ? validateAndSanitizePricingItems(input.pricingItems)
      : existing.pricingItems;

  const updatedAt = new Date().toISOString();

  db.prepare(`
    UPDATE proposals SET
      slug = @slug,
      title = @title,
      subtitle = @subtitle,
      agency_name = @agency_name,
      agency_email = @agency_email,
      agency_website = @agency_website,
      client_name = @client_name,
      client_company = @client_company,
      client_email = @client_email,
      cover_accent = @cover_accent,
      currency = @currency,
      tax_bps = @tax_bps,
      deposit_percent = @deposit_percent,
      valid_until = @valid_until,
      status = @status,
      blocks_json = @blocks_json,
      pricing_items_json = @pricing_items_json,
      updated_at = @updated_at
    WHERE id = @id
  `).run({
    id,
    slug: nextSlug,
    title,
    subtitle,
    agency_name: agencyName,
    agency_email: agencyEmail,
    agency_website: agencyWebsite,
    client_name: clientName,
    client_company: clientCompany,
    client_email: clientEmail,
    cover_accent: coverAccent,
    currency,
    tax_bps: taxBps,
    deposit_percent: depositPercent,
    valid_until: validUntil,
    status,
    blocks_json: JSON.stringify(blocks),
    pricing_items_json: JSON.stringify(pricingItems),
    updated_at: updatedAt,
  });

  return getProposalById(id)!;
}

export function deleteProposal(id: string): void {
  const db = getDb();
  const existing = getProposalById(id);
  if (!existing) {
    throw new DomainError("Proposal not found.", 404);
  }
  if (existing.status === "signed" || existing.status === "paid" || existing.receipt) {
    throw new DomainError(
      "Signed or paid proposals cannot be deleted to preserve the immutable acceptance receipt.",
      409
    );
  }
  db.prepare("DELETE FROM proposals WHERE id = ?").run(id);
}

export function recordProposalView(
  slug: string,
  meta: { userAgent: string; ipAddress: string }
): { viewCount: number; status: ProposalStatus } {
  const db = getDb();
  const row = db
    .prepare("SELECT id, status, view_count FROM proposals WHERE slug = ?")
    .get(slug) as { id: string; status: ProposalStatus; view_count: number } | undefined;
  if (!row) {
    throw new DomainError("Proposal not found.", 404);
  }

  const now = new Date().toISOString();
  const agent = sanitizePlainText(meta.userAgent || "Unknown client", 180, "userAgent");
  const ipHash = `ip_${sha256Hex(meta.ipAddress || "local").slice(0, 10)}`;

  // Only advance 'sent' -> 'viewed'. Never downgrade 'signed'/'paid' or overwrite 'draft'.
  const nextStatus: ProposalStatus = row.status === "sent" ? "viewed" : row.status;

  const tx = db.transaction(() => {
    db.prepare(
      "INSERT INTO proposal_views (id, proposal_id, viewed_at, viewer_agent, viewer_ip_hash) VALUES (?, ?, ?, ?, ?)"
    ).run(randomUUID(), row.id, now, agent, ipHash);

    db.prepare(
      "UPDATE proposals SET view_count = view_count + 1, last_viewed_at = ?, status = ? WHERE id = ?"
    ).run(now, nextStatus, row.id);
  });

  tx();
  return { viewCount: row.view_count + 1, status: nextStatus };
}

export interface AcceptProposalInput {
  signerName: string;
  signerEmail: string;
  signerTitle?: string;
  signerCompany?: string;
  signatureType: SignatureType;
  signatureData: string;
  acceptedTerms: boolean;
  selections: ItemSelectionInput[];
  // Optional client-reported totals for tamper detection — server ALWAYS recomputes authoritatively
  expectedTotalCents?: number;
  expectedDepositCents?: number;
  ipAddress: string;
  userAgent: string;
}

/**
 * Authoritatively accepts and cryptographically locks a proposal.
 * - Rejects already-signed/paid proposals (409 Conflict).
 * - Recomputes totals purely in integer cents from DB pricing items.
 * - Rejects client-tampered totals if expectedTotalCents / expectedDepositCents mismatch (409 Conflict).
 * - Computes canonical SHA-256 acceptance receipt and persists atomically.
 */
export function acceptProposal(slug: string, input: AcceptProposalInput): AcceptanceReceipt {
  const db = getDb();

  if (!input.acceptedTerms) {
    throw new DomainError("You must confirm acceptance of the proposal terms before signing.", 400);
  }

  const signerName = sanitizePlainText(input.signerName, 140, "signerName");
  if (signerName.length < 2) {
    throw new DomainError("Full legal name is required.", 400);
  }
  const signerEmail = validateEmail(input.signerEmail, "signerEmail");
  const signerTitle = sanitizePlainText(input.signerTitle ?? "", 120, "signerTitle");
  const signerCompany = sanitizePlainText(input.signerCompany ?? "", 120, "signerCompany");
  const signatureData = validateSignaturePayload(input.signatureType, input.signatureData);
  const ipAddress = sanitizePlainText(input.ipAddress || "127.0.0.1", 80, "ipAddress");
  const userAgent = sanitizePlainText(input.userAgent || "Unknown", 300, "userAgent");

  const tx = db.transaction((): AcceptanceReceipt => {
    const proposal = getProposalBySlug(slug);
    if (!proposal) {
      throw new DomainError("Proposal not found.", 404);
    }
    if (proposal.status === "signed" || proposal.status === "paid" || proposal.receipt) {
      throw new DomainError(
        "Proposal has already been signed and locked. Re-signing is not permitted.",
        409
      );
    }

    // Recompute totals strictly on the server from DB-stored pricing items
    const computed = calculateProposalTotals(
      proposal.pricingItems,
      input.selections,
      proposal.taxBps,
      proposal.depositPercent,
      proposal.currency
    );

    // Reject client-tampered total/deposit values explicitly
    if (
      input.expectedTotalCents !== undefined &&
      input.expectedTotalCents !== computed.totalCents
    ) {
      throw new DomainError(
        `Submitted total (${input.expectedTotalCents}) does not match authoritative server total (${computed.totalCents}).`,
        409
      );
    }
    if (
      input.expectedDepositCents !== undefined &&
      input.expectedDepositCents !== computed.depositCents
    ) {
      throw new DomainError(
        `Submitted deposit (${input.expectedDepositCents}) does not match authoritative server deposit (${computed.depositCents}).`,
        409
      );
    }

    const acceptedAt = new Date().toISOString();
    const { signatureSha256, canonicalPayload, receiptHash } = buildCanonicalReceipt({
      proposalId: proposal.id,
      proposalSlug: proposal.slug,
      proposalTitle: proposal.title,
      pricing: computed,
      signerName,
      signerEmail,
      signerTitle,
      signerCompany: signerCompany || proposal.clientCompany,
      signatureType: input.signatureType,
      signatureData,
      acceptedAt,
      ipAddress,
      userAgent,
    });

    const receiptId = `rcpt_${randomUUID().replace(/-/g, "").slice(0, 14)}`;

    db.prepare(`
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
        NULL, NULL, NULL, NULL
      )
    `).run({
      id: receiptId,
      proposal_id: proposal.id,
      proposal_slug: proposal.slug,
      proposal_title: proposal.title,
      currency: computed.currency,
      signer_name: signerName,
      signer_email: signerEmail,
      signer_title: signerTitle,
      signer_company: signerCompany || proposal.clientCompany,
      signature_type: input.signatureType,
      signature_data: signatureData,
      signature_sha256: signatureSha256,
      selected_items_json: JSON.stringify(computed.selectedItems),
      one_time_subtotal_cents: computed.oneTimeSubtotalCents,
      monthly_subtotal_cents: computed.monthlySubtotalCents,
      subtotal_cents: computed.subtotalCents,
      tax_bps: computed.taxBps,
      tax_cents: computed.taxCents,
      total_cents: computed.totalCents,
      deposit_percent: computed.depositPercent,
      deposit_cents: computed.depositCents,
      balance_due_later_cents: computed.balanceDueLaterCents,
      accepted_at: acceptedAt,
      ip_address: ipAddress,
      user_agent: userAgent,
      canonical_payload: canonicalPayload,
      receipt_hash: receiptHash,
    });

    db.prepare(
      "UPDATE proposals SET status = 'signed', updated_at = ? WHERE id = ?"
    ).run(acceptedAt, proposal.id);

    const row = db
      .prepare("SELECT * FROM acceptance_receipts WHERE id = ?")
      .get(receiptId) as ReceiptRow;
    return mapReceiptRow(row);
  });

  return tx();
}

export async function createDepositCheckoutForProposal(
  slug: string,
  baseUrl: string
): Promise<CheckoutSessionRecord> {
  const db = getDb();
  const proposal = getProposalBySlug(slug);
  if (!proposal) {
    throw new DomainError("Proposal not found.", 404);
  }
  if (!proposal.receipt) {
    throw new DomainError("Proposal must be signed before initiating deposit checkout.", 409);
  }
  if (proposal.status === "paid" || proposal.receipt.paidAt) {
    throw new DomainError("Deposit for this proposal has already been paid.", 409);
  }
  if (proposal.receipt.depositCents <= 0) {
    throw new DomainError("No deposit is due on this proposal.", 400);
  }

  const sessionRecordId = `chk_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const created = await createStripeDepositSession({
    proposal,
    receipt: proposal.receipt,
    sessionRecordId,
    baseUrl,
  });

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO checkout_sessions (
      id, proposal_id, receipt_id, provider, external_session_id,
      amount_cents, currency, status, checkout_url, created_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, NULL)
  `).run(
    sessionRecordId,
    proposal.id,
    proposal.receipt.id,
    created.provider,
    created.externalSessionId,
    proposal.receipt.depositCents,
    proposal.receipt.currency,
    created.checkoutUrl,
    now
  );

  const row = db
    .prepare("SELECT * FROM checkout_sessions WHERE id = ?")
    .get(sessionRecordId) as CheckoutRow;
  return mapCheckoutRow(row);
}

export function getCheckoutSessionById(sessionId: string): CheckoutSessionRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM checkout_sessions WHERE id = ?")
    .get(sessionId) as CheckoutRow | undefined;
  return row ? mapCheckoutRow(row) : null;
}

export interface StripeCheckoutEventPayload {
  id: string;
  type: string;
  data?: {
    object?: {
      id?: string;
      payment_intent?: string | null;
      amount_total?: number | null;
      currency?: string | null;
      metadata?: Record<string, string | undefined>;
    };
  };
}

/**
 * Idempotent Stripe webhook processor.
 * - Deduplicates strictly by `event.id` inside a SQLite transaction.
 * - Duplicate replays return `{ duplicate: true }` and perform ZERO state mutations.
 */
export function processStripeWebhookEvent(
  event: StripeCheckoutEventPayload,
  provider: "stripe" | "simulator" = "stripe"
): { processed: boolean; duplicate: boolean; proposalId?: string } {
  if (!event || typeof event.id !== "string" || !event.id.trim()) {
    throw new DomainError("Webhook event missing valid id.", 400);
  }
  if (typeof event.type !== "string" || !event.type.trim()) {
    throw new DomainError("Webhook event missing valid type.", 400);
  }

  const db = getDb();
  const now = new Date().toISOString();
  const payloadHash = sha256Hex(JSON.stringify(event));

  const tx = db.transaction(() => {
    const existingEvent = db
      .prepare("SELECT event_id FROM processed_webhook_events WHERE event_id = ?")
      .get(event.id);
    if (existingEvent) {
      return { processed: false, duplicate: true };
    }

    db.prepare(`
      INSERT INTO processed_webhook_events (event_id, event_type, provider, processed_at, payload_hash)
      VALUES (?, ?, ?, ?, ?)
    `).run(event.id, event.type, provider, now, payloadHash);

    if (event.type !== "checkout.session.completed") {
      return { processed: true, duplicate: false };
    }

    const obj = event.data?.object;
    const meta = obj?.metadata || {};
    const proposalId = meta.proposalId;
    const externalSessionId = obj?.id;

    let resolvedProposalId = proposalId;
    if (!resolvedProposalId && externalSessionId) {
      const sessRow = db
        .prepare("SELECT proposal_id FROM checkout_sessions WHERE external_session_id = ?")
        .get(externalSessionId) as { proposal_id: string } | undefined;
      resolvedProposalId = sessRow?.proposal_id;
    }

    if (!resolvedProposalId) {
      return { processed: true, duplicate: false };
    }

    const receiptRow = db
      .prepare("SELECT * FROM acceptance_receipts WHERE proposal_id = ?")
      .get(resolvedProposalId) as ReceiptRow | undefined;
    if (!receiptRow) {
      return { processed: true, duplicate: false };
    }

    // Verify amount if present (never mark paid if paid amount < required deposit cents)
    const reportedAmount =
      typeof obj?.amount_total === "number" ? obj.amount_total : receiptRow.deposit_cents;
    if (reportedAmount < receiptRow.deposit_cents) {
      throw new DomainError(
        `Paid amount (${reportedAmount}) is less than required deposit (${receiptRow.deposit_cents}).`,
        400
      );
    }

    const paymentRef =
      (typeof obj?.payment_intent === "string" && obj.payment_intent) ||
      externalSessionId ||
      event.id;

    db.prepare(`
      UPDATE acceptance_receipts
      SET paid_at = COALESCE(paid_at, ?),
          payment_provider = COALESCE(payment_provider, ?),
          payment_reference = COALESCE(payment_reference, ?),
          paid_amount_cents = COALESCE(paid_amount_cents, ?)
      WHERE proposal_id = ?
    `).run(now, provider, paymentRef, reportedAmount, resolvedProposalId);

    db.prepare(
      "UPDATE proposals SET status = 'paid', updated_at = ? WHERE id = ? AND status IN ('signed', 'paid')"
    ).run(now, resolvedProposalId);

    if (externalSessionId) {
      db.prepare(
        "UPDATE checkout_sessions SET status = 'completed', completed_at = COALESCE(completed_at, ?) WHERE external_session_id = ?"
      ).run(now, externalSessionId);
    }

    return { processed: true, duplicate: false, proposalId: resolvedProposalId };
  });

  return tx();
}

export function completeSimulatedCheckout(
  slug: string,
  sessionId: string
): { receipt: AcceptanceReceipt; duplicate: boolean } {
  const proposal = getProposalBySlug(slug);
  if (!proposal || !proposal.receipt) {
    throw new DomainError("Signed proposal not found.", 404);
  }
  const session = getCheckoutSessionById(sessionId);
  if (!session || session.proposalId !== proposal.id) {
    throw new DomainError("Checkout session not found for this proposal.", 404);
  }
  if (session.provider !== "simulator") {
    throw new DomainError("Cannot simulate payment for a live Stripe checkout session.", 403);
  }

  const event: StripeCheckoutEventPayload = {
    id: `evt_sim_${session.id}`,
    type: "checkout.session.completed",
    data: {
      object: {
        id: session.externalSessionId,
        payment_intent: `pi_sim_${session.id.slice(-8)}`,
        amount_total: session.amountCents,
        currency: session.currency.toLowerCase(),
        metadata: {
          proposalId: proposal.id,
          proposalSlug: proposal.slug,
          receiptId: proposal.receipt.id,
          sessionRecordId: session.id,
        },
      },
    },
  };

  const result = processStripeWebhookEvent(event, "simulator");
  const updated = getProposalBySlug(slug)!;
  return { receipt: updated.receipt!, duplicate: result.duplicate };
}

export function getDashboardMetrics(): DashboardMetrics {
  const db = getDb();
  const proposals = listProposals();

  const statusCounts: Record<ProposalStatus, number> = {
    draft: 0,
    sent: 0,
    viewed: 0,
    signed: 0,
    paid: 0,
  };

  let pipelineValueCents = 0;
  let signedValueCents = 0;
  let depositsCollectedCents = 0;
  let totalViews = 0;
  let sentOrBeyond = 0;
  let signedOrPaid = 0;

  for (const p of proposals) {
    statusCounts[p.status] += 1;
    totalViews += p.viewCount;

    if (p.status !== "draft") {
      sentOrBeyond += 1;
    }

    if (p.receipt) {
      signedValueCents += p.receipt.totalCents;
      if (p.status === "signed" || p.status === "paid") {
        signedOrPaid += 1;
      }
      if (p.status === "paid" && p.receipt.paidAmountCents) {
        depositsCollectedCents += p.receipt.paidAmountCents;
      }
    } else {
      const est = calculateProposalTotals(
        p.pricingItems,
        undefined,
        p.taxBps,
        p.depositPercent,
        p.currency
      );
      pipelineValueCents += est.totalCents;
    }
  }

  const acceptanceRatePercent =
    sentOrBeyond > 0 ? Math.round((signedOrPaid / sentOrBeyond) * 100) : 0;

  const recentViews = db
    .prepare(`
      SELECT
        v.id,
        v.proposal_id as proposalId,
        p.title as proposalTitle,
        p.slug as proposalSlug,
        p.client_company as clientCompany,
        v.viewed_at as viewedAt,
        v.viewer_agent as viewerAgent
      FROM proposal_views v
      JOIN proposals p ON p.id = v.proposal_id
      ORDER BY v.viewed_at DESC
      LIMIT 10
    `)
    .all() as DashboardMetrics["recentViews"];

  return {
    totalProposals: proposals.length,
    pipelineValueCents,
    signedValueCents,
    depositsCollectedCents,
    acceptanceRatePercent,
    totalViews,
    statusCounts,
    recentViews,
  };
}

export function isDomainOrValidationError(
  err: unknown
): err is DomainError | PricingValidationError | SecurityValidationError {
  return (
    err instanceof DomainError ||
    err instanceof PricingValidationError ||
    err instanceof SecurityValidationError
  );
}
