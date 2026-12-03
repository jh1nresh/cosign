import { NextRequest, NextResponse } from "next/server";
import { completeSimulatedCheckout, isDomainOrValidationError } from "@/lib/store";
import { dispatchEnterpriseCrmHook } from "../../../../../../../ee";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  try {
    const body = (await request.json()) as { sessionId?: string };
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
    }

    const result = completeSimulatedCheckout(slug, sessionId);

    await dispatchEnterpriseCrmHook("deposit.paid", {
      proposalSlug: slug,
      receiptId: result.receipt.id,
      paidAmountCents: result.receipt.paidAmountCents,
      provider: "simulator",
    });

    return NextResponse.json({
      paid: true,
      duplicate: result.duplicate,
      receipt: result.receipt,
    });
  } catch (err) {
    if (isDomainOrValidationError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Failed to complete simulated payment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
