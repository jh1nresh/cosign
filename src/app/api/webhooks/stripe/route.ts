import { NextRequest, NextResponse } from "next/server";
import {
  getStripeWebhookSecret,
  StripeVerificationError,
  verifyStripeWebhookSignature,
} from "@/lib/stripe";
import {
  isDomainOrValidationError,
  processStripeWebhookEvent,
  StripeCheckoutEventPayload,
} from "@/lib/store";
import { dispatchEnterpriseCrmHook } from "../../../../../ee";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");
  const webhookSecret = getStripeWebhookSecret();

  try {
    verifyStripeWebhookSignature(rawBody, signatureHeader, webhookSecret);
  } catch (err) {
    if (err instanceof StripeVerificationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Webhook signature verification failed." }, { status: 400 });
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
      await dispatchEnterpriseCrmHook("deposit.paid", {
        eventId: event.id,
        proposalId: result.proposalId,
        provider: "stripe",
      });
    }
    return NextResponse.json({
      received: true,
      processed: result.processed,
      duplicate: result.duplicate,
    });
  } catch (err) {
    if (isDomainOrValidationError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Webhook processing failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
