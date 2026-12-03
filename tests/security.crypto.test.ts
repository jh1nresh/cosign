import { describe, expect, it } from "vitest";
import { buildCanonicalReceipt, verifyReceiptIntegrity } from "../src/lib/crypto";
import {
  assertSafeUrl,
  isSafeUrl,
  SecurityValidationError,
  validateSignaturePayload,
} from "../src/lib/sanitize";
import { AcceptanceReceipt, PricingSummary } from "../src/lib/types";

describe("SHA-256 acceptance receipt determinism & tamper detection", () => {
  const basePricing: PricingSummary = {
    currency: "USD",
    selectedItems: [
      {
        id: "item_b",
        name: "Launch Film",
        description: "60s motion",
        unitPriceCents: 380_000,
        billingCycle: "one_time",
        isOptional: true,
        quantity: 1,
        lineTotalCents: 380_000,
      },
      {
        id: "item_a",
        name: "Brand Core",
        description: "Core scope",
        unitPriceCents: 950_000,
        billingCycle: "one_time",
        isOptional: false,
        quantity: 1,
        lineTotalCents: 950_000,
      },
    ],
    oneTimeSubtotalCents: 1_330_000,
    monthlySubtotalCents: 0,
    subtotalCents: 1_330_000,
    taxBps: 0,
    taxCents: 0,
    totalCents: 1_330_000,
    depositPercent: 50,
    depositCents: 665_000,
    balanceDueLaterCents: 665_000,
  };

  it("produces identical SHA-256 receipt hash regardless of input selectedItems array ordering", () => {
    const reversedPricing: PricingSummary = {
      ...basePricing,
      selectedItems: [...basePricing.selectedItems].reverse(),
    };

    const r1 = buildCanonicalReceipt({
      proposalId: "prop_1",
      proposalSlug: "demo",
      proposalTitle: "Brand Flagship",
      pricing: basePricing,
      signerName: "Elena Vance",
      signerEmail: "elena@kestrellabs.io",
      signerTitle: "VP Marketing",
      signerCompany: "Kestrel Labs",
      signatureType: "typed",
      signatureData: "Elena Vance",
      acceptedAt: "2026-12-03T12:00:00.000Z",
      ipAddress: "198.51.100.1",
      userAgent: "TestAgent/1.0",
    });

    const r2 = buildCanonicalReceipt({
      proposalId: "prop_1",
      proposalSlug: "demo",
      proposalTitle: "Brand Flagship",
      pricing: reversedPricing,
      signerName: "Elena Vance",
      signerEmail: "elena@kestrellabs.io",
      signerTitle: "VP Marketing",
      signerCompany: "Kestrel Labs",
      signatureType: "typed",
      signatureData: "Elena Vance",
      acceptedAt: "2026-12-03T12:00:00.000Z",
      ipAddress: "198.51.100.1",
      userAgent: "TestAgent/1.0",
    });

    expect(r1.canonicalPayload).toBe(r2.canonicalPayload);
    expect(r1.receiptHash).toBe(r2.receiptHash);
    expect(r1.receiptHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("detects post-acceptance tampering via verifyReceiptIntegrity", () => {
    const built = buildCanonicalReceipt({
      proposalId: "prop_1",
      proposalSlug: "demo",
      proposalTitle: "Brand Flagship",
      pricing: basePricing,
      signerName: "Elena Vance",
      signerEmail: "elena@kestrellabs.io",
      signerTitle: "VP Marketing",
      signerCompany: "Kestrel Labs",
      signatureType: "typed",
      signatureData: "Elena Vance",
      acceptedAt: "2026-12-03T12:00:00.000Z",
      ipAddress: "198.51.100.1",
      userAgent: "TestAgent/1.0",
    });

    const receipt: AcceptanceReceipt = {
      id: "rcpt_1",
      proposalId: "prop_1",
      proposalSlug: "demo",
      proposalTitle: "Brand Flagship",
      currency: "USD",
      signerName: "Elena Vance",
      signerEmail: "elena@kestrellabs.io",
      signerTitle: "VP Marketing",
      signerCompany: "Kestrel Labs",
      signatureType: "typed",
      signatureData: "Elena Vance",
      signatureSha256: built.signatureSha256,
      selectedItems: basePricing.selectedItems,
      oneTimeSubtotalCents: basePricing.oneTimeSubtotalCents,
      monthlySubtotalCents: basePricing.monthlySubtotalCents,
      subtotalCents: basePricing.subtotalCents,
      taxBps: basePricing.taxBps,
      taxCents: basePricing.taxCents,
      totalCents: basePricing.totalCents,
      depositPercent: basePricing.depositPercent,
      depositCents: basePricing.depositCents,
      balanceDueLaterCents: basePricing.balanceDueLaterCents,
      acceptedAt: "2026-12-03T12:00:00.000Z",
      ipAddress: "198.51.100.1",
      userAgent: "TestAgent/1.0",
      canonicalPayload: built.canonicalPayload,
      receiptHash: built.receiptHash,
      paidAt: null,
      paymentProvider: null,
      paymentReference: null,
      paidAmountCents: null,
    };

    expect(verifyReceiptIntegrity(receipt).valid).toBe(true);

    // Tamper total by 1 cent
    const tamperedTotal = { ...receipt, totalCents: receipt.totalCents - 1 };
    expect(verifyReceiptIntegrity(tamperedTotal).valid).toBe(false);

    // Tamper signature text
    const tamperedSig = { ...receipt, signatureData: "Someone Else" };
    expect(verifyReceiptIntegrity(tamperedSig).valid).toBe(false);
    expect(verifyReceiptIntegrity(tamperedSig).signatureMatch).toBe(false);
  });
});

describe("XSS / URL sanitization & signature validation", () => {
  it("rejects javascript:, data:, vbscript:, and protocol-relative URLs", () => {
    const malicious = [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(document.cookie)",
      "  javascript:void(0)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "//evil.example.com/phish",
      "https://example.com/\u0000evil",
    ];
    for (const bad of malicious) {
      expect(isSafeUrl(bad)).toBe(false);
      expect(() => assertSafeUrl(bad, "testUrl")).toThrow(SecurityValidationError);
    }

    expect(isSafeUrl("https://studionorth.co/work")).toBe(true);
    expect(isSafeUrl("http://localhost:3105/p/demo")).toBe(true);
    expect(isSafeUrl("/p/demo")).toBe(true);
    expect(isSafeUrl("")).toBe(true);
  });

  it("rejects SVG/HTML payloads in drawn or typed signatures", () => {
    expect(() =>
      validateSignaturePayload("drawn", "data:image/svg+xml;base64,PHN2Zz4=")
    ).toThrow(SecurityValidationError);

    expect(() =>
      validateSignaturePayload("typed", "<script>alert(1)</script>")
    ).toThrow(SecurityValidationError);

    const validPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    expect(validateSignaturePayload("drawn", validPng)).toBe(validPng);
    expect(validateSignaturePayload("typed", "Clara Lindholm")).toBe("Clara Lindholm");
  });
});
