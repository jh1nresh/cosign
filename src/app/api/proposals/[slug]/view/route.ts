import { NextRequest, NextResponse } from "next/server";
import { isDomainOrValidationError, recordProposalView } from "@/lib/store";

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  try {
    const forwarded = request.headers.get("x-forwarded-for");
    const ipAddress = forwarded ? forwarded.split(",")[0].trim() : "127.0.0.1";
    const userAgent = request.headers.get("user-agent") || "Unknown browser";

    const result = recordProposalView(slug, { ipAddress, userAgent });
    return NextResponse.json(result);
  } catch (err) {
    if (isDomainOrValidationError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to record view." }, { status: 500 });
  }
}
