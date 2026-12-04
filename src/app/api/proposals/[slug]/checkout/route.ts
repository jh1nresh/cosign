import { NextRequest, NextResponse } from "next/server";
import { createDepositCheckoutForProposal, getCheckoutSessionById, getProposalBySlug, jsonError } from "@/lib/store";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const sessionId = req.nextUrl.searchParams.get("sessionId");
  if (!sessionId) return NextResponse.json({ error: "sessionId query param is required." }, { status: 400 });
  const proposal = getProposalBySlug((await params).slug);
  if (!proposal) return NextResponse.json({ error: "Proposal not found." }, { status: 404 });
  const session = getCheckoutSessionById(sessionId);
  if (!session || session.proposalId !== proposal.id) return NextResponse.json({ error: "Checkout session not found." }, { status: 404 });
  return NextResponse.json({ session });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || req.nextUrl.origin || "http://localhost:3105";
    return NextResponse.json({ session: await createDepositCheckoutForProposal((await params).slug, origin) }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Failed to create deposit checkout.");
  }
}
