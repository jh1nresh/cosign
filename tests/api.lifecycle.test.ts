import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import { resetDbConnectionForTests } from "../src/lib/db";
import { createStripeSignatureHeader } from "../src/lib/stripe";
import { verifyReceiptIntegrity } from "../src/lib/crypto";
import {
  GET as adminListProposals,
  POST as adminCreateProposal,
} from "../src/app/api/admin/proposals/route";
import {
  PATCH as adminPatchProposal,
  DELETE as adminDeleteProposal,
} from "../src/app/api/admin/proposals/[id]/route";
import { POST as recordViewRoute } from "../src/app/api/proposals/[slug]/view/route";
import { POST as acceptProposalRoute } from "../src/app/api/proposals/[slug]/accept/route";
import { POST as createCheckoutRoute } from "../src/app/api/proposals/[slug]/checkout/route";
import { POST as simulateCheckoutRoute } from "../src/app/api/proposals/[slug]/checkout/simulate/route";
import { POST as stripeWebhookRoute } from "../src/app/api/webhooks/stripe/route";
import { GET as publicProposalRoute } from "../src/app/api/proposals/[slug]/route";

describe("End-to-end API lifecycle, auth boundaries, immutability & Stripe webhooks", () => {
  let tmpDir: string;
  const origEnv = { ...process.env };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cosign-test-"));
    process.env.COSIGN_DB_PATH = path.join(tmpDir, "test.db");
    process.env.COSIGN_SKIP_SEED = "1";
    process.env.COSIGN_ADMIN_TOKEN = "super-secret-studio-token-2026";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_cosine_secret_12345";
    delete process.env.STRIPE_SECRET_KEY; // test simulator + webhook paths cleanly
    resetDbConnectionForTests();
  });

  afterEach(() => {
    resetDbConnectionForTests();
    process.env = { ...origEnv };
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const adminHeaders = () => ({
    "Content-Type": "application/json",
    Authorization: "Bearer super-secret-studio-token-2026",
  });

  it("enforces admin auth boundaries on /api/admin/* endpoints", async () => {
    const unauthGet = await adminListProposals(
      new NextRequest("http://localhost:3105/api/admin/proposals")
    );
    expect(unauthGet.status).toBe(401);

    const wrongTokenGet = await adminListProposals(
      new NextRequest("http://localhost:3105/api/admin/proposals", {
        headers: { Authorization: "Bearer wrong-token" },
      })
    );
    expect(wrongTokenGet.status).toBe(401);

    const authGet = await adminListProposals(
      new NextRequest("http://localhost:3105/api/admin/proposals", {
        headers: adminHeaders(),
      })
    );
    expect(authGet.status).toBe(200);
  });

  it("rejects XSS javascript: URLs when creating or updating proposals", async () => {
    const res = await adminCreateProposal(
      new NextRequest("http://localhost:3105/api/admin/proposals", {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({
          title: "Malicious Link Test",
          clientName: "Alice",
          clientCompany: "Acme",
          agencyWebsite: "javascript:alert(1)",
        }),
      })
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/unsafe URL/i);
  });

  it("enforces server-side recomputation, post-signature immutability, and idempotent Stripe HMAC webhooks", async () => {
    // 1. Create a proposal as admin
    const createRes = await adminCreateProposal(
      new NextRequest("http://localhost:3105/api/admin/proposals", {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({
          slug: "kestrel-test",
          title: "Kestrel Flagship Build",
          clientName: "Elena Vance",
          clientCompany: "Kestrel Labs",
          clientEmail: "elena@kestrellabs.io",
          status: "sent",
          taxBps: 825, // 8.25%
          depositPercent: 50,
          pricingItems: [
            {
              id: "core",
              name: "Core Build",
              description: "Required base scope",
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
              id: "addon",
              name: "Launch Film",
              description: "Optional add-on",
              unitPriceCents: 200_000, // $2,000
              billingCycle: "one_time",
              isOptional: true,
              selectedByDefault: false,
              quantity: 1,
              minQty: 1,
              maxQty: 1,
              allowQuantityChange: false,
            },
          ],
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { proposal } = await createRes.json();

    // 2. Record client view -> transitions 'sent' to 'viewed'
    const viewRes = await recordViewRoute(
      new NextRequest("http://localhost:3105/api/proposals/kestrel-test/view", {
        method: "POST",
        headers: { "user-agent": "VitestClient/1.0" },
      }),
      { params: Promise.resolve({ slug: "kestrel-test" }) }
    );
    expect(viewRes.status).toBe(200);
    const viewData = await viewRes.json();
    expect(viewData.status).toBe("viewed");
    expect(viewData.viewCount).toBe(1);

    // 3. Reject client-tampered total during acceptance (client claims $100 instead of $12,990)
    const tamperedRes = await acceptProposalRoute(
      new NextRequest("http://localhost:3105/api/proposals/kestrel-test/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: "Elena Vance",
          signerEmail: "elena@kestrellabs.io",
          signerTitle: "VP Marketing",
          signerCompany: "Kestrel Labs",
          signatureType: "typed",
          signatureData: "Elena Vance",
          acceptedTerms: true,
          selections: [
            { itemId: "core", selected: true, quantity: 1 },
            { itemId: "addon", selected: true, quantity: 1 },
          ],
          expectedTotalCents: 10_000, // tampered!
        }),
      }),
      { params: Promise.resolve({ slug: "kestrel-test" }) }
    );
    expect(tamperedRes.status).toBe(409);

    // 4. Legitimate acceptance: subtotal = 1,200,000; tax 8.25% = 99,000; total = 1,299,000; deposit 50% = 649,500
    const acceptRes = await acceptProposalRoute(
      new NextRequest("http://localhost:3105/api/proposals/kestrel-test/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: "Elena Vance",
          signerEmail: "elena@kestrellabs.io",
          signerTitle: "VP Marketing",
          signerCompany: "Kestrel Labs",
          signatureType: "typed",
          signatureData: "Elena Vance",
          acceptedTerms: true,
          selections: [
            { itemId: "core", selected: true, quantity: 1 },
            { itemId: "addon", selected: true, quantity: 1 },
          ],
          expectedTotalCents: 1_299_000,
          expectedDepositCents: 649_500,
        }),
      }),
      { params: Promise.resolve({ slug: "kestrel-test" }) }
    );
    expect(acceptRes.status).toBe(201);
    const { receipt } = await acceptRes.json();
    expect(receipt.totalCents).toBe(1_299_000);
    expect(receipt.depositCents).toBe(649_500);
    expect(verifyReceiptIntegrity(receipt).valid).toBe(true);

    // 5. Post-signature immutability: cannot re-sign, edit, or delete
    const resignRes = await acceptProposalRoute(
      new NextRequest("http://localhost:3105/api/proposals/kestrel-test/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: "Attacker",
          signerEmail: "attacker@evil.io",
          signatureType: "typed",
          signatureData: "Attacker",
          acceptedTerms: true,
          selections: [{ itemId: "core", selected: true, quantity: 1 }],
        }),
      }),
      { params: Promise.resolve({ slug: "kestrel-test" }) }
    );
    expect(resignRes.status).toBe(409);

    const mutateRes = await adminPatchProposal(
      new NextRequest(`http://localhost:3105/api/admin/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: adminHeaders(),
        body: JSON.stringify({ title: "Altered Title After Signing" }),
      }),
      { params: Promise.resolve({ id: proposal.id }) }
    );
    expect(mutateRes.status).toBe(409);

    const delRes = await adminDeleteProposal(
      new NextRequest(`http://localhost:3105/api/admin/proposals/${proposal.id}`, {
        method: "DELETE",
        headers: adminHeaders(),
      }),
      { params: Promise.resolve({ id: proposal.id }) }
    );
    expect(delRes.status).toBe(409);

    // 6. Create deposit checkout session
    const chkRes = await createCheckoutRoute(
      new NextRequest("http://localhost:3105/api/proposals/kestrel-test/checkout", {
        method: "POST",
      }),
      { params: Promise.resolve({ slug: "kestrel-test" }) }
    );
    expect(chkRes.status).toBe(201);
    const { session } = await chkRes.json();
    expect(session.amountCents).toBe(649_500);

    // 7. Stripe webhook signature rejection on tampered payload & stale timestamp
    const webhookEvent = {
      id: "evt_stripe_unique_001",
      type: "checkout.session.completed",
      data: {
        object: {
          id: session.externalSessionId,
          payment_intent: "pi_live_verified_001",
          amount_total: 649_500,
          currency: "usd",
          metadata: {
            proposalId: proposal.id,
            proposalSlug: "kestrel-test",
            receiptId: receipt.id,
          },
        },
      },
    };
    const rawBody = JSON.stringify(webhookEvent);

    const badSigRes = await stripeWebhookRoute(
      new NextRequest("http://localhost:3105/api/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "stripe-signature": "t=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000",
        },
        body: rawBody,
      })
    );
    expect(badSigRes.status).toBe(400);

    // 8. Valid HMAC-signed webhook marks proposal 'paid'
    const validSig = createStripeSignatureHeader(
      rawBody,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
    const okWebhookRes = await stripeWebhookRoute(
      new NextRequest("http://localhost:3105/api/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "stripe-signature": validSig,
        },
        body: rawBody,
      })
    );
    expect(okWebhookRes.status).toBe(200);
    const webhookJson = await okWebhookRes.json();
    expect(webhookJson).toEqual({
      received: true,
      processed: true,
      duplicate: false,
    });

    // 9. Replaying the exact same Stripe event ID is a strict idempotent no-op
    const replayRes = await stripeWebhookRoute(
      new NextRequest("http://localhost:3105/api/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "stripe-signature": validSig,
        },
        body: rawBody,
      })
    );
    expect(replayRes.status).toBe(200);
    const replayJson = await replayRes.json();
    expect(replayJson).toEqual({
      received: true,
      processed: false,
      duplicate: true,
    });

    // Confirm final public proposal state is 'paid' with verified receipt
    const finalRes = await publicProposalRoute(
      new NextRequest("http://localhost:3105/api/proposals/kestrel-test"),
      { params: Promise.resolve({ slug: "kestrel-test" }) }
    );
    const finalData = await finalRes.json();
    expect(finalData.proposal.status).toBe("paid");
    expect(finalData.proposal.receipt.paidAmountCents).toBe(649_500);
    expect(finalData.receiptIntegrity.valid).toBe(true);
  });

  it("supports end-to-end local Test-Mode Simulator checkout completion", async () => {
    const createRes = await adminCreateProposal(
      new NextRequest("http://localhost:3105/api/admin/proposals", {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({
          slug: "sim-flow",
          title: "Simulator Flow Test",
          clientName: "Sam Rivera",
          clientCompany: "Orbit Studio",
          clientEmail: "sam@orbit.co",
          depositPercent: 40,
        }),
      })
    );
    expect(createRes.status).toBe(201);

    const acceptRes = await acceptProposalRoute(
      new NextRequest("http://localhost:3105/api/proposals/sim-flow/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: "Sam Rivera",
          signerEmail: "sam@orbit.co",
          signatureType: "typed",
          signatureData: "Sam Rivera",
          acceptedTerms: true,
          selections: [{ itemId: "item_core_scope", selected: true, quantity: 1 }],
        }),
      }),
      { params: Promise.resolve({ slug: "sim-flow" }) }
    );
    expect(acceptRes.status).toBe(201);

    const checkoutRes = await createCheckoutRoute(
      new NextRequest("http://localhost:3105/api/proposals/sim-flow/checkout", {
        method: "POST",
      }),
      { params: Promise.resolve({ slug: "sim-flow" }) }
    );
    expect(checkoutRes.status).toBe(201);
    const { session } = await checkoutRes.json();
    expect(session.provider).toBe("simulator");

    const simRes = await simulateCheckoutRoute(
      new NextRequest("http://localhost:3105/api/proposals/sim-flow/checkout/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      }),
      { params: Promise.resolve({ slug: "sim-flow" }) }
    );
    expect(simRes.status).toBe(200);
    const simData = await simRes.json();
    expect(simData.paid).toBe(true);
    expect(simData.receipt.paymentProvider).toBe("simulator");
  });
});
