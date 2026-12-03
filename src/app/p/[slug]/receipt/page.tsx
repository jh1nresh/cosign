import { notFound, redirect } from "next/navigation";
import { getProposalBySlug } from "@/lib/store";
import { verifyReceiptIntegrity } from "@/lib/crypto";
import { ReceiptView } from "@/components/ReceiptView";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProposalReceiptPage({ params }: PageProps) {
  const { slug } = await params;
  const proposal = getProposalBySlug(slug);
  if (!proposal) {
    notFound();
  }
  if (!proposal.receipt) {
    redirect(`/p/${slug}`);
  }

  const integrity = verifyReceiptIntegrity(proposal.receipt);

  return (
    <ReceiptView
      proposal={proposal}
      receipt={proposal.receipt}
      integrityValid={integrity.valid}
    />
  );
}
