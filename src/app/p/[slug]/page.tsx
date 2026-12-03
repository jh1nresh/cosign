import { notFound } from "next/navigation";
import { getProposalBySlug } from "@/lib/store";
import { isStripeConfigured } from "@/lib/stripe";
import { ProposalClientView } from "@/components/ProposalClientView";
import { isEnterpriseFeatureEnabled } from "../../../../ee";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ checkout?: string }>;
}

export default async function ClientProposalPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const proposal = getProposalBySlug(slug);

  if (!proposal) {
    notFound();
  }

  return (
    <ProposalClientView
      initialProposal={proposal}
      stripeMode={isStripeConfigured() ? "live" : "simulator"}
      showBrandingBadge={!isEnterpriseFeatureEnabled("remove_branding_badge")}
      initialCheckoutSessionId={query.checkout ?? null}
    />
  );
}
