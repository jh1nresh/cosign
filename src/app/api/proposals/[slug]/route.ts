import { NextResponse } from "next/server";
import { getProposalBySlug } from "@/lib/store";
import { verifyReceiptIntegrity } from "@/lib/crypto";
import { isStripeConfigured } from "@/lib/stripe";
import { isEnterpriseFeatureEnabled } from "../../../../../ee";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const proposal = getProposalBySlug(slug);
  if (!proposal) {
    return NextResponse.json({ error: "Proposal not found." }, { status: 404 });
  }

  const receiptIntegrity = proposal.receipt
    ? verifyReceiptIntegrity(proposal.receipt)
    : null;

  return NextResponse.json({
    proposal,
    receiptIntegrity,
    stripeMode: isStripeConfigured() ? "live" : "simulator",
    showBrandingBadge: !isEnterpriseFeatureEnabled("remove_branding_badge"),
  });
}
