import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthorizedAdmin } from "@/lib/auth";
import { deleteProposal, getProposalById, jsonError, updateProposal, UpdateProposalInput } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  if (!isRequestAuthorizedAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const proposal = getProposalById((await params).id);
  return proposal ? NextResponse.json({ proposal }) : NextResponse.json({ error: "Proposal not found." }, { status: 404 });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!isRequestAuthorizedAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ proposal: updateProposal((await params).id, (await req.json()) as UpdateProposalInput) });
  } catch (err) {
    return jsonError(err, "Failed to update proposal.");
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  if (!isRequestAuthorizedAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    deleteProposal((await params).id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return jsonError(err, "Failed to delete proposal.");
  }
}
