import { createHash } from "crypto";
import { AcceptanceReceipt, ComputedLineItem, PricingSummary, SignatureType } from "./types";

/**
 * Recursively serializes JSON with lexicographically sorted object keys
 * so canonical SHA-256 hashing is 100% deterministic across runtimes and key orders.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJsonStringify(item)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    "{" +
    keys
      .map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`)
      .join(",") +
    "}"
  );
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

export function buildCanonicalReceipt(input: ReceiptHashInput): {
  signatureSha256: string;
  canonicalPayload: string;
  receiptHash: string;
} {
  const signatureSha256 = sha256Hex(input.signatureData);

  // Sort selected items deterministically by item id
  const normalizedItems: Array<Pick<
    ComputedLineItem,
    "id" | "name" | "unitPriceCents" | "billingCycle" | "quantity" | "lineTotalCents"
  >> = [...input.pricing.selectedItems]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((item) => ({
      id: item.id,
      name: item.name,
      unitPriceCents: item.unitPriceCents,
      billingCycle: item.billingCycle,
      quantity: item.quantity,
      lineTotalCents: item.lineTotalCents,
    }));

  const payloadObject = {
    schemaVersion: "cosine.acceptance.v1",
    proposal: {
      id: input.proposalId,
      slug: input.proposalSlug,
      title: input.proposalTitle,
      currency: input.pricing.currency,
    },
    selectedItems: normalizedItems,
    totals: {
      oneTimeSubtotalCents: input.pricing.oneTimeSubtotalCents,
      monthlySubtotalCents: input.pricing.monthlySubtotalCents,
      subtotalCents: input.pricing.subtotalCents,
      taxBps: input.pricing.taxBps,
      taxCents: input.pricing.taxCents,
      totalCents: input.pricing.totalCents,
      depositPercent: input.pricing.depositPercent,
      depositCents: input.pricing.depositCents,
      balanceDueLaterCents: input.pricing.balanceDueLaterCents,
    },
    signer: {
      fullName: input.signerName,
      email: input.signerEmail,
      title: input.signerTitle,
      company: input.signerCompany,
      signatureType: input.signatureType,
      signatureSha256,
    },
    audit: {
      acceptedAt: input.acceptedAt,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    },
  };

  const canonicalPayload = canonicalJsonStringify(payloadObject);
  const receiptHash = sha256Hex(canonicalPayload);
  return { signatureSha256, canonicalPayload, receiptHash };
}

export function verifyReceiptIntegrity(receipt: AcceptanceReceipt): {
  valid: boolean;
  recomputedHash: string;
  signatureMatch: boolean;
} {
  const recomputedSigHash = sha256Hex(receipt.signatureData);
  const signatureMatch = recomputedSigHash === receipt.signatureSha256;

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

  const valid =
    signatureMatch &&
    rebuilt.receiptHash === receipt.receiptHash &&
    rebuilt.canonicalPayload === receipt.canonicalPayload;

  return {
    valid,
    recomputedHash: rebuilt.receiptHash,
    signatureMatch,
  };
}
