import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getDatabaseAdapterInfo } from "@/lib/db-adapter";
import { isStripeConfigured } from "@/lib/stripe";
import { isAdminAuthRequired } from "@/lib/auth";
import { getEnterpriseEntitlements } from "../../../../ee";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    db.prepare("SELECT 1").get();
    return NextResponse.json({
      ok: true,
      service: "cosign",
      database: getDatabaseAdapterInfo(),
      stripeMode: isStripeConfigured() ? "live" : "simulator",
      adminAuthProtected: isAdminAuthRequired(),
      edition: getEnterpriseEntitlements().tier,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Health check failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
