import { NextRequest, NextResponse } from "next/server";
import {
  createDepositCheckoutForProposal,
  getCheckoutSessionById,
  getProposalBySlug,
  isDomainOrValidationError,
} from "@/lib/store";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const sessionId = request.nextUrl.searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "sessionId query param is required." }, { status: 400 });
  }
  const proposal = getProposalBySlug(slug);
  if (!proposal) {
    return NextResponse.json({ error: "Proposal not found." }, { status: 404 });
  }
  const session = getCheckoutSessionById(sessionId);
  if (!session || session.proposalId !== proposal.id) {
    return NextResponse.json({ error: "Checkout session not found." }, { status: 404 });
  }
  return NextResponse.json({ session });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  try {
    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      request.nextUrl.origin ||
      "http://localhost:3105";
    const session = await createDepositCheckoutForProposal(slug, origin);
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    if (isDomainOrValidationError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Failed to create deposit checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
