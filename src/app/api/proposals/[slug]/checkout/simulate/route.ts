import { NextRequest, NextResponse } from "next/server";
import { completeSimulatedCheckout, jsonError } from "@/lib/store";
import { dispatchEnterpriseCrmHook } from "../../../../../../../ee";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const body = (await req.json()) as { sessionId?: string };
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
    const result = completeSimulatedCheckout(slug, sessionId);
    await dispatchEnterpriseCrmHook("deposit.paid", {
      proposalSlug: slug, receiptId: result.receipt.id, paidAmountCents: result.receipt.paidAmountCents, provider: "simulator",
    });
    return NextResponse.json({ paid: true, duplicate: result.duplicate, receipt: result.receipt });
  } catch (err) {
    return jsonError(err, "Failed to complete simulated payment.");
  }
}
