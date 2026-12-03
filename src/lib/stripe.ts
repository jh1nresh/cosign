import { createHmac, timingSafeEqual } from "crypto";
import { AcceptanceReceipt, Proposal } from "./types";

export class StripeVerificationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "StripeVerificationError";
    this.statusCode = statusCode;
  }
}

export function isStripeConfigured(): boolean {
  return Boolean((process.env.STRIPE_SECRET_KEY || "").trim());
}

export function getStripeWebhookSecret(): string {
  return (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
}

/**
 * Generates a standard Stripe `Stripe-Signature` header (`t=<unix>,v1=<hmac_sha256>`).
 * Used for both testing and internal Test-Mode Simulator webhook dispatch.
 */
export function createStripeSignatureHeader(
  rawBody: string,
  webhookSecret: string,
  timestampSeconds = Math.floor(Date.now() / 1000)
): string {
  const signedPayload = `${timestampSeconds}.${rawBody}`;
  const v1 = createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");
  return `t=${timestampSeconds},v1=${v1}`;
}

/**
 * Verifies Stripe webhook HMAC-SHA256 signature (`t=...,v1=...`) using constant-time comparison
 * and enforces replay timestamp tolerance (default 300 seconds).
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  options?: { toleranceSeconds?: number; nowSeconds?: number }
): { timestamp: number } {
  if (!webhookSecret) {
    throw new StripeVerificationError("STRIPE_WEBHOOK_SECRET is not configured.", 500);
  }
  if (!signatureHeader) {
    throw new StripeVerificationError("Missing stripe-signature header.", 400);
  }

  const parts = signatureHeader.split(",").map((p) => p.trim());
  let timestampStr = "";
  const v1Signatures: string[] = [];

  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex);
    const val = part.slice(eqIndex + 1);
    if (key === "t") timestampStr = val;
    if (key === "v1") v1Signatures.push(val);
  }

  if (!timestampStr || v1Signatures.length === 0) {
    throw new StripeVerificationError("Malformed stripe-signature header.", 400);
  }

  const timestamp = Number.parseInt(timestampStr, 10);
  if (!Number.isFinite(timestamp) || String(timestamp) !== timestampStr) {
    throw new StripeVerificationError("Invalid timestamp in stripe-signature header.", 400);
  }

  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const toleranceSeconds = options?.toleranceSeconds ?? 300;
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    throw new StripeVerificationError(
      "Stripe webhook timestamp outside allowed tolerance window.",
      400
    );
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedHex = createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  const matched = v1Signatures.some((sig) => {
    if (!/^[a-fA-F0-9]{64}$/.test(sig)) return false;
    const candidateBuf = Buffer.from(sig, "hex");
    if (candidateBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(candidateBuf, expectedBuf);
  });

  if (!matched) {
    throw new StripeVerificationError("Invalid Stripe webhook signature.", 400);
  }

  return { timestamp };
}

export interface CreatedStripeCheckout {
  provider: "stripe" | "simulator";
  externalSessionId: string;
  checkoutUrl: string;
}

/**
 * Creates a real Stripe Checkout Session via the Stripe REST API when STRIPE_SECRET_KEY is configured.
 * Falls back cleanly to a local persisted Test-Mode Checkout Simulator URL when unconfigured.
 */
export async function createStripeDepositSession(params: {
  proposal: Proposal;
  receipt: AcceptanceReceipt;
  sessionRecordId: string;
  baseUrl: string;
}): Promise<CreatedStripeCheckout> {
  const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
  const cleanBase = params.baseUrl.replace(/\/+$/, "");

  if (!secretKey) {
    const externalSessionId = `cs_sim_${params.sessionRecordId.replace(/[^a-zA-Z0-9]/g, "")}`;
    return {
      provider: "simulator",
      externalSessionId,
      checkoutUrl: `${cleanBase}/p/${encodeURIComponent(params.proposal.slug)}?checkout=${encodeURIComponent(params.sessionRecordId)}`,
    };
  }

  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set(
    "success_url",
    `${cleanBase}/p/${encodeURIComponent(params.proposal.slug)}/receipt?paid=1`
  );
  form.set(
    "cancel_url",
    `${cleanBase}/p/${encodeURIComponent(params.proposal.slug)}?canceled=1`
  );
  form.set("customer_email", params.receipt.signerEmail);
  form.set("client_reference_id", params.proposal.id);

  // Single exact deposit line item derived from server-locked integer cents
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", params.receipt.currency.toLowerCase());
  form.set("line_items[0][price_data][unit_amount]", String(params.receipt.depositCents));
  form.set(
    "line_items[0][price_data][product_data][name]",
    `${params.proposal.title} — ${params.receipt.depositPercent}% Acceptance Deposit`
  );
  form.set(
    "line_items[0][price_data][product_data][description]",
    `Signed by ${params.receipt.signerName} (${params.receipt.signerCompany}) · Receipt ${params.receipt.receiptHash.slice(0, 12)}`
  );

  form.set("metadata[proposalId]", params.proposal.id);
  form.set("metadata[proposalSlug]", params.proposal.slug);
  form.set("metadata[receiptId]", params.receipt.id);
  form.set("metadata[receiptHash]", params.receipt.receiptHash);
  form.set("metadata[sessionRecordId]", params.sessionRecordId);

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": `cosign_checkout_${params.receipt.id}_${params.sessionRecordId}`,
    },
    body: form.toString(),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Stripe Checkout creation failed (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { id?: string; url?: string };
  if (!data.id || !data.url) {
    throw new Error("Stripe API response missing checkout session id or url.");
  }

  return {
    provider: "stripe",
    externalSessionId: data.id,
    checkoutUrl: data.url,
  };
}
