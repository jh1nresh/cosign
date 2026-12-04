import { NextRequest, NextResponse } from "next/server";
import { getStripeWebhookSecret, StripeVerificationError, verifyStripeWebhookSignature } from "@/lib/stripe";
import { jsonError, processStripeWebhookEvent, StripeCheckoutEventPayload } from "@/lib/store";
import { dispatchEnterpriseCrmHook } from "../../../../../ee";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  try {
    verifyStripeWebhookSignature(rawBody, req.headers.get("stripe-signature"), getStripeWebhookSecret());
  } catch (err) {
    const status = err instanceof StripeVerificationError ? err.statusCode : 400;
    return NextResponse.json({ error: err instanceof Error ? err.message : "Webhook signature verification failed." }, { status });
  }

  let event: StripeCheckoutEventPayload;
  try {
    event = JSON.parse(rawBody) as StripeCheckoutEventPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON webhook payload." }, { status: 400 });
  }

  try {
    const result = processStripeWebhookEvent(event, "stripe");
    if (result.processed && !result.duplicate && event.type === "checkout.session.completed") {
      await dispatchEnterpriseCrmHook("deposit.paid", { eventId: event.id, proposalId: result.proposalId, provider: "stripe" });
    }
    return NextResponse.json({ received: true, processed: result.processed, duplicate: result.duplicate });
  } catch (err) {
    return jsonError(err, "Webhook processing failed.");
  }
}
