import { NextRequest, NextResponse } from "next/server";
import { acceptProposal, jsonError } from "@/lib/store";
import { ItemSelectionInput, SignatureType } from "@/lib/types";
import { dispatchEnterpriseCrmHook } from "../../../../../../ee";

type Ctx = { params: Promise<{ slug: string }> };

interface AcceptBody {
  signerName?: string; signerEmail?: string; signerTitle?: string; signerCompany?: string;
  signatureType?: SignatureType; signatureData?: string; acceptedTerms?: boolean;
  selections?: ItemSelectionInput[]; expectedTotalCents?: number; expectedDepositCents?: number;
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  try {
    const body = (await req.json()) as AcceptBody;
    const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1";
    const receipt = acceptProposal(slug, {
      signerName: body.signerName ?? "",
      signerEmail: body.signerEmail ?? "",
      signerTitle: body.signerTitle ?? "",
      signerCompany: body.signerCompany ?? "",
      signatureType: body.signatureType === "drawn" ? "drawn" : "typed",
      signatureData: body.signatureData ?? "",
      acceptedTerms: Boolean(body.acceptedTerms),
      selections: Array.isArray(body.selections) ? body.selections : [],
      expectedTotalCents: typeof body.expectedTotalCents === "number" ? body.expectedTotalCents : undefined,
      expectedDepositCents: typeof body.expectedDepositCents === "number" ? body.expectedDepositCents : undefined,
      ipAddress,
      userAgent: req.headers.get("user-agent") || "Unknown client",
    });
    await dispatchEnterpriseCrmHook("proposal.signed", {
      proposalSlug: slug, receiptId: receipt.id, receiptHash: receipt.receiptHash,
      totalCents: receipt.totalCents, depositCents: receipt.depositCents,
    });
    return NextResponse.json({ receipt }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Failed to accept proposal.");
  }
}
