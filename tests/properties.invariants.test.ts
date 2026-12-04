import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import {
  calculateProposalTotals,
  PricingValidationError,
} from "../src/lib/pricing";
import {
  buildCanonicalReceipt,
  canonicalJsonStringify,
  verifyReceiptIntegrity,
} from "../src/lib/crypto";
import {
  assertSafeUrl,
  isSafeUrl,
  SecurityValidationError,
  validateIsoDate,
  validateSignaturePayload,
} from "../src/lib/sanitize";
import {
  createStripeSignatureHeader,
  StripeVerificationError,
  verifyStripeWebhookSignature,
} from "../src/lib/stripe";
import { getDb, getDbPath, resetDbConnectionForTests } from "../src/lib/db";
import { getDatabaseAdapterInfo } from "../src/lib/db-adapter";
import {
  acceptProposal,
  completeSimulatedCheckout,
  createDepositCheckoutForProposal,
  createProposal,
  deleteProposal,
  DomainError,
  getDashboardMetrics,
  getProposalBySlug,
  listProposals,
  processStripeWebhookEvent,
  recordProposalView,
  updateProposal,
} from "../src/lib/store";
import { POST as acceptProposalRoute } from "../src/app/api/proposals/[slug]/accept/route";
import { POST as simulateCheckoutRoute } from "../src/app/api/proposals/[slug]/checkout/simulate/route";
import { AcceptanceReceipt, ItemSelectionInput, PricingItem } from "../src/lib/types";

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VALID_TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("Property tests: BigInt integer-cent pricing & overflow soundness", () => {
  it("upholds all accounting invariants across 1,000 randomized pricing configurations", () => {
    const rand = createRng(987654321);
    const currencies = ["USD", "EUR", "GBP"];

    for (let trial = 0; trial < 1_000; trial++) {
      const count = 1 + Math.floor(rand() * 12);
      const items: PricingItem[] = [];
      const selections: ItemSelectionInput[] = [];

      for (let i = 0; i < count; i++) {
        const isOptional = i > 0 && rand() > 0.35;
        const allowQuantityChange = rand() > 0.4;
        const minQty = 1 + Math.floor(rand() * 3);
        const maxQty = allowQuantityChange ? minQty + Math.floor(rand() * 25) : minQty;
        const defaultQty = minQty;
        // Include notorious odd-cent values + large $10M+ values
        const unitPriceCents =
          rand() > 0.85
            ? Math.floor(rand() * 1_000_000_000)
            : Math.floor(rand() * 500_000) + (i % 2 === 0 ? 99 : 33);

        items.push({
          id: `i_${i}`,
          name: `Scope ${i}`,
          description: `Item ${i}`,
          unitPriceCents,
          billingCycle: rand() > 0.65 ? "monthly" : "one_time",
          isOptional,
          selectedByDefault: !isOptional || rand() > 0.5,
          quantity: defaultQty,
          minQty,
          maxQty,
          allowQuantityChange,
        });

        const qty = allowQuantityChange
          ? minQty + Math.floor(rand() * (maxQty - minQty + 1))
          : defaultQty;
        selections.push({
          itemId: `i_${i}`,
          selected: isOptional ? rand() > 0.45 : true,
          quantity: qty,
        });
      }

      const taxBps = Math.floor(rand() * 10_001);
      const depositPercent = Math.floor(rand() * 101);
      const currency = currencies[trial % currencies.length];

      const res = calculateProposalTotals(items, selections, taxBps, depositPercent, currency);

      expect(Number.isSafeInteger(res.oneTimeSubtotalCents)).toBe(true);
      expect(Number.isSafeInteger(res.monthlySubtotalCents)).toBe(true);
      expect(Number.isSafeInteger(res.subtotalCents)).toBe(true);
      expect(Number.isSafeInteger(res.taxCents)).toBe(true);
      expect(Number.isSafeInteger(res.totalCents)).toBe(true);
      expect(Number.isSafeInteger(res.depositCents)).toBe(true);
      expect(Number.isSafeInteger(res.balanceDueLaterCents)).toBe(true);

      expect(res.subtotalCents).toBe(res.oneTimeSubtotalCents + res.monthlySubtotalCents);
      expect(res.totalCents).toBe(res.subtotalCents + res.taxCents);
      expect(res.depositCents).toBeGreaterThanOrEqual(0);
      expect(res.depositCents).toBeLessThanOrEqual(res.totalCents);
      expect(res.depositCents + res.balanceDueLaterCents).toBe(res.totalCents);

      // Required items must always appear in selectedItems
      for (const item of items) {
        if (!item.isOptional) {
          expect(res.selectedItems.some((s) => s.id === item.id)).toBe(true);
        }
      }
      // Every selected item quantity must lie strictly within [minQty, maxQty]
      for (const chosen of res.selectedItems) {
        const spec = items.find((x) => x.id === chosen.id)!;
        expect(chosen.quantity).toBeGreaterThanOrEqual(spec.minQty);
        expect(chosen.quantity).toBeLessThanOrEqual(spec.maxQty);
        expect(chosen.lineTotalCents).toBe(chosen.unitPriceCents * chosen.quantity);
      }
    }
  });

  it("counterexample: rejects BigInt total overflow above MAX_SAFE_INTEGER instead of losing cent precision", () => {
    const hugeItems: PricingItem[] = Array.from({ length: 50 }, (_, idx) => ({
      id: `huge_${idx}`,
      name: `Mega Scope ${idx}`,
      description: "Overflow probe",
      unitPriceCents: 100_000_000_00, // $100M
      billingCycle: "one_time",
      isOptional: false,
      selectedByDefault: true,
      quantity: 10_000,
      minQty: 1,
      maxQty: 10_000,
      allowQuantityChange: false,
    }));
    // 50 * 10^10 * 10^4 = 5 * 10^15 subtotal; + 100% tax = 10^16 > Number.MAX_SAFE_INTEGER
    expect(() => calculateProposalTotals(hugeItems, undefined, 10_000, 50, "USD")).toThrow(
      PricingValidationError
    );
  });

  it("counterexample: rejects duplicate item IDs, duplicate selections, and fixed-qty overrides across 100 trials", () => {
    const rand = createRng(1337);
    for (let t = 0; t < 100; t++) {
      const fixedQty = 1 + Math.floor(rand() * 5);
      const item: PricingItem = {
        id: "dup_id",
        name: "Fixed Scope",
        description: "desc",
        unitPriceCents: 50_000,
        billingCycle: "one_time",
        isOptional: false,
        selectedByDefault: true,
        quantity: fixedQty,
        minQty: 1,
        maxQty: 10,
        allowQuantityChange: false,
      };
      expect(() => calculateProposalTotals([item, { ...item }], undefined, 0, 50)).toThrow(
        PricingValidationError
      );
      expect(() =>
        calculateProposalTotals(
          [item],
          [
            { itemId: "dup_id", selected: true, quantity: fixedQty },
            { itemId: "dup_id", selected: true, quantity: fixedQty },
          ],
          0,
          50
        )
      ).toThrow(PricingValidationError);
      expect(() =>
        calculateProposalTotals(
          [item],
          [{ itemId: "dup_id", selected: true, quantity: fixedQty + 1 }],
          0,
          50
        )
      ).toThrow(PricingValidationError);
    }
  });
});

describe("Property tests: Canonical SHA-256 receipt determinism & tamper-evidence", () => {
  it("matches canonicalJsonStringify byte-for-byte, is permutation-invariant, and catches any 1-cent or 1-char mutation (250 trials)", () => {
    const rand = createRng(424242);

    for (let trial = 0; trial < 250; trial++) {
      const n = 2 + Math.floor(rand() * 5);
      const items: PricingItem[] = Array.from({ length: n }, (_, i) => ({
        id: `itm_${(n - i).toString().padStart(2, "0")}_${trial}`,
        name: `Deliverable "${i}" \\ scope`,
        description: `Desc ${i}`,
        unitPriceCents: 10_000 + Math.floor(rand() * 900_000),
        billingCycle: i % 2 === 0 ? "one_time" : "monthly",
        isOptional: false,
        selectedByDefault: true,
        quantity: 1 + Math.floor(rand() * 4),
        minQty: 1,
        maxQty: 5,
        allowQuantityChange: true,
      }));

      const pricing = calculateProposalTotals(
        items,
        undefined,
        Math.floor(rand() * 2000),
        Math.floor(rand() * 101),
        "USD"
      );

      // Shuffle selectedItems copy randomly
      const shuffled = [...pricing.selectedItems].sort(() => rand() - 0.5);
      const baseInput = {
        proposalId: `prop_${trial}`,
        proposalSlug: `slug-${trial}`,
        proposalTitle: `Proposal Title #${trial}`,
        pricing,
        signerName: `Signer ${trial}`,
        signerEmail: `signer${trial}@example.com`,
        signerTitle: "Director",
        signerCompany: `Company ${trial}`,
        signatureType: "typed" as const,
        signatureData: `Signer ${trial}`,
        acceptedAt: "2026-12-04T12:00:00.000Z",
        ipAddress: "198.51.100.7",
        userAgent: "CosignPropTest/1.0",
      };

      const r1 = buildCanonicalReceipt(baseInput);
      const r2 = buildCanonicalReceipt({
        ...baseInput,
        pricing: { ...pricing, selectedItems: shuffled },
      });

      // Determinism across selectedItems orderings
      expect(r1.canonicalPayload).toBe(r2.canonicalPayload);
      expect(r1.receiptHash).toBe(r2.receiptHash);

      // Exact byte-for-byte equivalence with recursive canonicalJsonStringify
      const parsed = JSON.parse(r1.canonicalPayload);
      expect(canonicalJsonStringify(parsed)).toBe(r1.canonicalPayload);

      const receipt: AcceptanceReceipt = {
        id: `rcpt_${trial}`,
        proposalId: baseInput.proposalId,
        proposalSlug: baseInput.proposalSlug,
        proposalTitle: baseInput.proposalTitle,
        currency: pricing.currency,
        signerName: baseInput.signerName,
        signerEmail: baseInput.signerEmail,
        signerTitle: baseInput.signerTitle,
        signerCompany: baseInput.signerCompany,
        signatureType: baseInput.signatureType,
        signatureData: baseInput.signatureData,
        signatureSha256: r1.signatureSha256,
        selectedItems: pricing.selectedItems,
        oneTimeSubtotalCents: pricing.oneTimeSubtotalCents,
        monthlySubtotalCents: pricing.monthlySubtotalCents,
        subtotalCents: pricing.subtotalCents,
        taxBps: pricing.taxBps,
        taxCents: pricing.taxCents,
        totalCents: pricing.totalCents,
        depositPercent: pricing.depositPercent,
        depositCents: pricing.depositCents,
        balanceDueLaterCents: pricing.balanceDueLaterCents,
        acceptedAt: baseInput.acceptedAt,
        ipAddress: baseInput.ipAddress,
        userAgent: baseInput.userAgent,
        canonicalPayload: r1.canonicalPayload,
        receiptHash: r1.receiptHash,
        paidAt: null,
        paymentProvider: null,
        paymentReference: null,
        paidAmountCents: null,
      };

      expect(verifyReceiptIntegrity(receipt).valid).toBe(true);
      // 1-cent mutation MUST invalidate receipt
      expect(verifyReceiptIntegrity({ ...receipt, totalCents: receipt.totalCents + 1 }).valid).toBe(
        false
      );
      // 1-char scope mutation MUST invalidate receipt
      const mutatedItems = receipt.selectedItems.map((x, idx) =>
        idx === 0 ? { ...x, name: `${x.name}!` } : x
      );
      expect(verifyReceiptIntegrity({ ...receipt, selectedItems: mutatedItems }).valid).toBe(false);
    }
  });
});

describe("Property tests: XSS, URL, SVG/PNG signature smuggling & date validation", () => {
  it("rejects 300+ malicious URLs, smuggled SVG-in-PNG data URIs, oversized signatures, and invalid dates", () => {
    const rand = createRng(77777);
    const badSchemes = ["javascript:", "JAVASCRIPT:", "JaVaScRiPt:", "data:", "vbscript:", "file:", "blob:"];
    const payloads = ["alert(1)", "void(0)", "<svg onload=alert(1)>", "document.cookie"];

    for (let i = 0; i < 300; i++) {
      const scheme = badSchemes[Math.floor(rand() * badSchemes.length)];
      const payload = payloads[Math.floor(rand() * payloads.length)];
      const candidate =
        i % 5 === 0
          ? `//evil-${i}.example/phish`
          : i % 5 === 1
            ? `/\\evil-${i}.example`
            : i % 5 === 2
              ? `https://ok.example/\u0007bad-${i}`
              : `${" ".repeat(i % 3)}${scheme}${payload}`;
      expect(isSafeUrl(candidate)).toBe(false);
      expect(() => assertSafeUrl(candidate)).toThrow(SecurityValidationError);
    }

    // Counterexample: SVG/HTML base64 smuggled under data:image/png;base64,... prefix!
    const smuggledSvg = `data:image/png;base64,${Buffer.from("<svg onload=alert(1)>").toString("base64")}`;
    expect(() => validateSignaturePayload("drawn", smuggledSvg)).toThrow(SecurityValidationError);

    // Oversized (>260KB) PNG data URI rejected
    const oversizedPng = VALID_TINY_PNG + "A".repeat(260_100);
    expect(() => validateSignaturePayload("drawn", oversizedPng)).toThrow(SecurityValidationError);

    // Valid real PNG passes
    expect(validateSignaturePayload("drawn", VALID_TINY_PNG)).toBe(VALID_TINY_PNG);

    // Invalid calendar dates rejected
    for (const badDate of ["not-a-date", "2026-02-30", "2026-13-01", "2026/12/04"]) {
      expect(() => validateIsoDate(badDate)).toThrow(SecurityValidationError);
    }
    expect(validateIsoDate("2026-12-31")).toBe("2026-12-31");
    expect(validateIsoDate(null)).toBeNull();
  });

  it("verifies Stripe HMAC signatures across 150 randomized payloads and rejects tampered/stale ones", () => {
    const rand = createRng(555123);
    const secret = "whsec_prop_test_secret_999";

    for (let i = 0; i < 150; i++) {
      const nowSec = 1_750_000_000 + Math.floor(rand() * 100_000);
      const body = JSON.stringify({ id: `evt_${i}`, amount: Math.floor(rand() * 1_000_000) });
      const validHeader = createStripeSignatureHeader(body, secret, nowSec);

      expect(
        verifyStripeWebhookSignature(body, validHeader, secret, { nowSeconds: nowSec + 10 })
      ).toEqual({ timestamp: nowSec });

      // Stale (>300s) rejected
      expect(() =>
        verifyStripeWebhookSignature(body, validHeader, secret, { nowSeconds: nowSec + 301 })
      ).toThrow(StripeVerificationError);

      // Tampered body rejected
      expect(() =>
        verifyStripeWebhookSignature(`${body} `, validHeader, secret, { nowSeconds: nowSec })
      ).toThrow(StripeVerificationError);
    }
  });
});

describe("Stateful invariant & counterexample proofs (DB + concurrency + rollup equivalence)", () => {
  let tmpDir: string;
  const origEnv = { ...process.env };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cosign-prop-"));
    process.env.COSIGN_DB_PATH = path.join(tmpDir, "prop.db");
    process.env.COSIGN_SKIP_SEED = "1";
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.VERCEL;
    resetDbConnectionForTests();
  });

  afterEach(() => {
    resetDbConnectionForTests();
    process.env = { ...origEnv };
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("counterexample: expired proposals CANNOT be signed (410 Gone)", async () => {
    createProposal({
      slug: "expired-offer",
      title: "Expired Retainer",
      clientName: "Alex Mercer",
      clientCompany: "OldCo",
      validUntil: "2020-01-01",
      status: "sent",
    });

    const res = await acceptProposalRoute(
      new NextRequest("http://localhost:3105/api/proposals/expired-offer/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: "Alex Mercer",
          signerEmail: "alex@oldco.io",
          signatureType: "typed",
          signatureData: "Alex Mercer",
          acceptedTerms: true,
          selections: [{ itemId: "item_core_scope", selected: true, quantity: 1 }],
        }),
      }),
      { params: Promise.resolve({ slug: "expired-offer" }) }
    );

    expect(res.status).toBe(410);
    const p = getProposalBySlug("expired-offer")!;
    expect(p.status).toBe("sent");
    expect(p.receipt).toBeNull();
  });

  it("counterexample: concurrent double-sign race returns strictly [201, 409] with exactly one receipt", async () => {
    createProposal({
      slug: "race-double-sign",
      title: "Concurrency Guard",
      clientName: "Jordan Lee",
      clientCompany: "RaceCo",
      status: "sent",
    });

    const makeReq = (name: string) =>
      acceptProposalRoute(
        new NextRequest("http://localhost:3105/api/proposals/race-double-sign/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            signerName: name,
            signerEmail: "jordan@raceco.io",
            signatureType: "typed",
            signatureData: name,
            acceptedTerms: true,
            selections: [{ itemId: "item_core_scope", selected: true, quantity: 1 }],
          }),
        }),
        { params: Promise.resolve({ slug: "race-double-sign" }) }
      );

    const responses = await Promise.all([makeReq("Jordan First"), makeReq("Jordan Second")]);
    const statuses = responses.map((r) => r.status).sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const receiptCount = (
      getDb()
        .prepare("SELECT COUNT(*) as c FROM acceptance_receipts WHERE proposal_slug = ?")
        .get("race-double-sign") as { c: number }
    ).c;
    expect(receiptCount).toBe(1);
  });

  it("counterexample: webhook CANNOT mark unsigned proposal paid, and rejects NaN / underpayment / currency mismatch", () => {
    const unsigned = createProposal({
      slug: "unsigned-webhook",
      title: "Unsigned Proposal",
      clientName: "Pat",
      clientCompany: "UnsignedCo",
      status: "sent",
    });

    // Payment webhook for unsigned proposal must NEVER transition it to 'paid'
    processStripeWebhookEvent(
      {
        id: "evt_unsigned_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_unsigned_1",
            amount_total: 500_000,
            currency: "usd",
            metadata: { proposalId: unsigned.id },
          },
        },
      },
      "stripe"
    );
    expect(getProposalBySlug("unsigned-webhook")!.status).toBe("sent");

    // Sign it now, then test NaN, underpayment, and currency mismatch
    const receipt = acceptProposal("unsigned-webhook", {
      signerName: "Pat",
      signerEmail: "pat@unsigned.co",
      signatureType: "typed",
      signatureData: "Pat",
      acceptedTerms: true,
      selections: [{ itemId: "item_core_scope", selected: true, quantity: 1 }],
      ipAddress: "127.0.0.1",
      userAgent: "Vitest",
    });

    // NaN amount_total must throw 400 (previously bypassed `<` check!)
    expect(() =>
      processStripeWebhookEvent(
        {
          id: "evt_nan_amt",
          type: "checkout.session.completed",
          data: {
            object: {
              id: "cs_nan",
              amount_total: Number.NaN,
              currency: "usd",
              metadata: { proposalId: unsigned.id },
            },
          },
        },
        "stripe"
      )
    ).toThrow(DomainError);

    // Underpayment by 1 cent must throw 400
    expect(() =>
      processStripeWebhookEvent(
        {
          id: "evt_underpay",
          type: "checkout.session.completed",
          data: {
            object: {
              id: "cs_underpay",
              amount_total: receipt.depositCents - 1,
              currency: "usd",
              metadata: { proposalId: unsigned.id },
            },
          },
        },
        "stripe"
      )
    ).toThrow(DomainError);

    // Currency mismatch (EUR vs USD) must throw 400
    expect(() =>
      processStripeWebhookEvent(
        {
          id: "evt_wrong_currency",
          type: "checkout.session.completed",
          data: {
            object: {
              id: "cs_eur",
              amount_total: receipt.depositCents,
              currency: "eur",
              metadata: { proposalId: unsigned.id },
            },
          },
        },
        "stripe"
      )
    ).toThrow(DomainError);

    expect(getProposalBySlug("unsigned-webhook")!.status).toBe("signed");
  });

  it("counterexample: simulator endpoint is strictly blocked (403) when a live Stripe session exists", async () => {
    const p = createProposal({
      slug: "stripe-live-block",
      title: "Live Stripe Proposal",
      clientName: "Morgan",
      clientCompany: "StripeCo",
      status: "sent",
    });
    const receipt = acceptProposal("stripe-live-block", {
      signerName: "Morgan",
      signerEmail: "morgan@stripeco.io",
      signatureType: "typed",
      signatureData: "Morgan",
      acceptedTerms: true,
      selections: [{ itemId: "item_core_scope", selected: true, quantity: 1 }],
      ipAddress: "127.0.0.1",
      userAgent: "Vitest",
    });

    // Create a simulator session first
    const simSession = await createDepositCheckoutForProposal(
      "stripe-live-block",
      "http://localhost:3105"
    );

    // Now insert a live Stripe checkout session for the same proposal
    getDb()
      .prepare(
        `INSERT INTO checkout_sessions (
          id, proposal_id, receipt_id, provider, external_session_id,
          amount_cents, currency, status, checkout_url, created_at, completed_at
        ) VALUES (?, ?, ?, 'stripe', ?, ?, 'USD', 'open', ?, ?, NULL)`
      )
      .run(
        "chk_live_001",
        p.id,
        receipt.id,
        "cs_live_real_999",
        receipt.depositCents,
        "https://checkout.stripe.com/c/pay/cs_live_real_999",
        new Date().toISOString()
      );

    // Trying to simulate via either the live session OR the earlier simulator session MUST be 403!
    for (const targetSessionId of ["chk_live_001", simSession.id]) {
      const res = await simulateCheckoutRoute(
        new NextRequest("http://localhost:3105/api/proposals/stripe-live-block/checkout/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: targetSessionId }),
        }),
        { params: Promise.resolve({ slug: "stripe-live-block" }) }
      );
      expect(res.status).toBe(403);
    }

    expect(() => completeSimulatedCheckout("stripe-live-block", simSession.id)).toThrow(DomainError);
    expect(getProposalBySlug("stripe-live-block")!.status).toBe("signed");
  });

  it("proves ACID O(1) dashboard rollup equals brute-force scan across 100 randomized mutations", () => {
    const rand = createRng(20261204);
    const createdIds: Array<{ id: string; slug: string }> = [];

    const assertRollupMatchesScan = () => {
      const metrics = getDashboardMetrics();
      const proposals = listProposals();
      const statusCounts = { draft: 0, sent: 0, viewed: 0, signed: 0, paid: 0 };
      let pipeline = 0;
      let signed = 0;
      let deposits = 0;
      let views = 0;
      let sentOrBeyond = 0;
      let signedOrPaid = 0;

      for (const p of proposals) {
        statusCounts[p.status] += 1;
        views += p.viewCount;
        if (p.status !== "draft") sentOrBeyond += 1;
        if (p.receipt) {
          signed += p.receipt.totalCents;
          if (p.status === "signed" || p.status === "paid") signedOrPaid += 1;
          if (p.status === "paid" && p.receipt.paidAmountCents) {
            deposits += p.receipt.paidAmountCents;
          }
        } else {
          pipeline += calculateProposalTotals(
            p.pricingItems,
            undefined,
            p.taxBps,
            p.depositPercent,
            p.currency
          ).totalCents;
        }
      }
      const expectedRate = sentOrBeyond > 0 ? Math.round((signedOrPaid / sentOrBeyond) * 100) : 0;

      expect(metrics.totalProposals).toBe(proposals.length);
      expect(metrics.statusCounts).toEqual(statusCounts);
      expect(metrics.totalViews).toBe(views);
      expect(metrics.pipelineValueCents).toBe(pipeline);
      expect(metrics.signedValueCents).toBe(signed);
      expect(metrics.depositsCollectedCents).toBe(deposits);
      expect(metrics.acceptanceRatePercent).toBe(expectedRate);
    };

    for (let step = 0; step < 100; step++) {
      const op = rand();
      if (createdIds.length < 4 || op < 0.32) {
        const p = createProposal({
          slug: `rollup-${step}`,
          title: `Rollup Deal ${step}`,
          clientName: `Client ${step}`,
          clientCompany: `Co ${step}`,
          status: rand() > 0.4 ? "sent" : "draft",
          taxBps: rand() > 0.5 ? 825 : 0,
          depositPercent: 25 + Math.floor(rand() * 51),
        });
        createdIds.push({ id: p.id, slug: p.slug });
      } else {
        const pickIdx = Math.floor(rand() * createdIds.length);
        const pick = createdIds[pickIdx];
        const current = getProposalBySlug(pick.slug);
        if (!current) continue;

        if (op < 0.5 && !current.receipt) {
          updateProposal(current.id, {
            title: `Updated ${step}`,
            taxBps: Math.floor(rand() * 1500),
            status: rand() > 0.5 ? "sent" : "draft",
          });
        } else if (op < 0.68) {
          recordProposalView(current.slug, { userAgent: "PropBot", ipAddress: `10.0.0.${step}` });
        } else if (op < 0.84 && !current.receipt) {
          acceptProposal(current.slug, {
            signerName: "Signer Name",
            signerEmail: "signer@co.io",
            signatureType: "typed",
            signatureData: "Signer Name",
            acceptedTerms: true,
            selections: [{ itemId: "item_core_scope", selected: true, quantity: 1 }],
            ipAddress: "127.0.0.1",
            userAgent: "PropBot",
          });
        } else if (op < 0.94 && current.status === "signed" && current.receipt) {
          processStripeWebhookEvent(
            {
              id: `evt_rollup_${step}`,
              type: "checkout.session.completed",
              data: {
                object: {
                  id: `cs_rollup_${step}`,
                  amount_total: current.receipt.depositCents,
                  currency: current.currency.toLowerCase(),
                  metadata: { proposalId: current.id },
                },
              },
            },
            "stripe"
          );
        } else if (!current.receipt) {
          deleteProposal(current.id);
          createdIds.splice(pickIdx, 1);
        }
      }
      assertRollupMatchesScan();
    }
  });

  it("routes SQLite cleanly to /tmp/cosign/cosign.db under VERCEL=1", () => {
    delete process.env.COSIGN_DB_PATH;
    process.env.VERCEL = "1";
    expect(getDbPath()).toBe(path.join("/tmp", "cosign", "cosign.db"));
    expect(getDatabaseAdapterInfo().target).toBe("/tmp/cosign/cosign.db");
  });
});
