import { createHash } from "crypto";
import { AcceptanceReceipt, PricingSummary, SignatureType } from "./types";

/**
 * Recursively serializes JSON with lexicographically sorted object keys
 * so canonical SHA-256 hashing is 100% deterministic across runtimes and key orders.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    let out = "[";
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out += ",";
      out += canonicalJsonStringify(value[i]);
    }
    return out + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length > 1) keys.sort();
  let out = "{";
  let first = true;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = obj[k];
    if (v === undefined) continue;
    if (!first) out += ",";
    first = false;
    out += `${JSON.stringify(k)}:${canonicalJsonStringify(v)}`;
  }
  return out + "}";
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export interface ReceiptHashInput {
  proposalId: string;
  proposalSlug: string;
  proposalTitle: string;
  pricing: PricingSummary;
  signerName: string;
  signerEmail: string;
  signerTitle: string;
  signerCompany: string;
  signatureType: SignatureType;
  signatureData: string;
  acceptedAt: string;
  ipAddress: string;
  userAgent: string;
}

const j = JSON.stringify;

/**
 * Builds the canonical cosign.acceptance.v1 JSON payload directly in sorted key order
 * (byte-for-byte identical to canonicalJsonStringify) and returns its SHA-256 digest.
 */
export function buildCanonicalReceipt(input: ReceiptHashInput): {
  signatureSha256: string;
  canonicalPayload: string;
  receiptHash: string;
} {
  const signatureSha256 = sha256Hex(input.signatureData);
  const items = input.pricing.selectedItems;
  const sorted = items.length > 1 ? [...items].sort((a, b) => a.id.localeCompare(b.id)) : items;

  let itemsJson = "[";
  for (let i = 0; i < sorted.length; i++) {
    const it = sorted[i];
    if (i > 0) itemsJson += ",";
    itemsJson +=
      `{"billingCycle":${j(it.billingCycle)},"id":${j(it.id)},"lineTotalCents":${it.lineTotalCents},` +
      `"name":${j(it.name)},"quantity":${it.quantity},"unitPriceCents":${it.unitPriceCents}}`;
  }
  itemsJson += "]";

  const p = input.pricing;
  // Exact lexicographical key order: audit, proposal, schemaVersion, selectedItems, signer, totals
  const canonicalPayload =
    `{"audit":{"acceptedAt":${j(input.acceptedAt)},"ipAddress":${j(input.ipAddress)},"userAgent":${j(input.userAgent)}},` +
    `"proposal":{"currency":${j(p.currency)},"id":${j(input.proposalId)},"slug":${j(input.proposalSlug)},"title":${j(input.proposalTitle)}},` +
    `"schemaVersion":"cosign.acceptance.v1",` +
    `"selectedItems":${itemsJson},` +
    `"signer":{"company":${j(input.signerCompany)},"email":${j(input.signerEmail)},"fullName":${j(input.signerName)},` +
    `"signatureSha256":${j(signatureSha256)},"signatureType":${j(input.signatureType)},"title":${j(input.signerTitle)}},` +
    `"totals":{"balanceDueLaterCents":${p.balanceDueLaterCents},"depositCents":${p.depositCents},"depositPercent":${p.depositPercent},` +
    `"monthlySubtotalCents":${p.monthlySubtotalCents},"oneTimeSubtotalCents":${p.oneTimeSubtotalCents},` +
    `"subtotalCents":${p.subtotalCents},"taxBps":${p.taxBps},"taxCents":${p.taxCents},"totalCents":${p.totalCents}}}`;

  return {
    signatureSha256,
    canonicalPayload,
    receiptHash: sha256Hex(canonicalPayload),
  };
}

export function verifyReceiptIntegrity(receipt: AcceptanceReceipt): {
  valid: boolean;
  recomputedHash: string;
  signatureMatch: boolean;
} {
  const rebuilt = buildCanonicalReceipt({
    proposalId: receipt.proposalId,
    proposalSlug: receipt.proposalSlug,
    proposalTitle: receipt.proposalTitle,
    pricing: {
      currency: receipt.currency,
      selectedItems: receipt.selectedItems,
      oneTimeSubtotalCents: receipt.oneTimeSubtotalCents,
      monthlySubtotalCents: receipt.monthlySubtotalCents,
      subtotalCents: receipt.subtotalCents,
      taxBps: receipt.taxBps,
      taxCents: receipt.taxCents,
      totalCents: receipt.totalCents,
      depositPercent: receipt.depositPercent,
      depositCents: receipt.depositCents,
      balanceDueLaterCents: receipt.balanceDueLaterCents,
    },
    signerName: receipt.signerName,
    signerEmail: receipt.signerEmail,
    signerTitle: receipt.signerTitle,
    signerCompany: receipt.signerCompany,
    signatureType: receipt.signatureType,
    signatureData: receipt.signatureData,
    acceptedAt: receipt.acceptedAt,
    ipAddress: receipt.ipAddress,
    userAgent: receipt.userAgent,
  });

  const signatureMatch = rebuilt.signatureSha256 === receipt.signatureSha256;
  const valid =
    signatureMatch &&
    rebuilt.receiptHash === receipt.receiptHash &&
    rebuilt.canonicalPayload === receipt.canonicalPayload;

  return { valid, recomputedHash: rebuilt.receiptHash, signatureMatch };
}
