import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthorizedAdmin } from "@/lib/auth";
import { createProposal, CreateProposalInput, getDashboardMetrics, jsonError, listProposals } from "@/lib/store";

export async function GET(req: NextRequest) {
  if (!isRequestAuthorizedAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ proposals: listProposals(), metrics: getDashboardMetrics() });
}

export async function POST(req: NextRequest) {
  if (!isRequestAuthorizedAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ proposal: createProposal((await req.json()) as CreateProposalInput) }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Failed to create proposal.");
  }
}
