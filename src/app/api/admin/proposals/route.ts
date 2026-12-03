import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthorizedAdmin } from "@/lib/auth";
import {
  createProposal,
  CreateProposalInput,
  getDashboardMetrics,
  isDomainOrValidationError,
  listProposals,
} from "@/lib/store";

export async function GET(request: NextRequest) {
  if (!isRequestAuthorizedAdmin(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const proposals = listProposals();
  const metrics = getDashboardMetrics();
  return NextResponse.json({ proposals, metrics });
}

export async function POST(request: NextRequest) {
  if (!isRequestAuthorizedAdmin(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as CreateProposalInput;
    const proposal = createProposal(body);
    return NextResponse.json({ proposal }, { status: 201 });
  } catch (err) {
    if (isDomainOrValidationError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Failed to create proposal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
