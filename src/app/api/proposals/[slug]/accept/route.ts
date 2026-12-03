import { NextRequest, NextResponse } from "next/server";
import { acceptProposal, isDomainOrValidationError } from "@/lib/store";
import { ItemSelectionInput, SignatureType } from "@/lib/types";
import { dispatchEnterpriseCrmHook } from "../../../../../../ee";

type RouteContext = { params: Promise<{ slug: string }> };

interface AcceptBody {
  signerName?: string;
  signerEmail?: string;
  signerTitle?: string;
  signerCompany?: string;
  signatureType?: SignatureType;
  signatureData?: string;
  acceptedTerms?: boolean;
  selections?: ItemSelectionInput[];
  expectedTotalCents?: number;
  expectedDepositCents?: number;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;

  try {
    const body = (await request.json()) as AcceptBody;
    const forwarded = request.headers.get("x-forwarded-for");
    const ipAddress = forwarded ? forwarded.split(",")[0].trim() : "127.0.0.1";
    const userAgent = request.headers.get("user-agent") || "Unknown client";

    const receipt = acceptProposal(slug, {
      signerName: body.signerName ?? "",
      signerEmail: body.signerEmail ?? "",
      signerTitle: body.signerTitle ?? "",
      signerCompany: body.signerCompany ?? "",
      signatureType: body.signatureType === "drawn" ? "drawn" : "typed",
      signatureData: body.signatureData ?? "",
      acceptedTerms: Boolean(body.acceptedTerms),
      selections: Array.isArray(body.selections) ? body.selections : [],
      expectedTotalCents:
        typeof body.expectedTotalCents === "number" ? body.expectedTotalCents : undefined,
      expectedDepositCents:
        typeof body.expectedDepositCents === "number"
          ? body.expectedDepositCents
          : undefined,
      ipAddress,
      userAgent,
    });

    await dispatchEnterpriseCrmHook("proposal.signed", {
      proposalSlug: slug,
      receiptId: receipt.id,
      receiptHash: receipt.receiptHash,
      totalCents: receipt.totalCents,
      depositCents: receipt.depositCents,
    });

    return NextResponse.json({ receipt }, { status: 201 });
  } catch (err) {
    if (isDomainOrValidationError(err)) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Failed to accept proposal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
