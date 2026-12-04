import { NextRequest, NextResponse } from "next/server";
import { jsonError, recordProposalView } from "@/lib/store";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1";
    return NextResponse.json(recordProposalView((await params).slug, { ipAddress, userAgent: req.headers.get("user-agent") || "Unknown browser" }));
  } catch (err) {
    return jsonError(err, "Failed to record view.");
  }
}
