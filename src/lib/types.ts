export type ProposalStatus = "draft" | "sent" | "viewed" | "signed" | "paid";

export type CoverAccent =
  | "veridian"
  | "obsidian"
  | "terracotta"
  | "cobalt"
  | "espresso";

export type BlockType =
  | "summary"
  | "deliverables"
  | "timeline"
  | "testimonial"
  | "terms"
  | "note";

export interface ContentBlock {
  id: string;
  type: BlockType;
  eyebrow: string;
  heading: string;
  body: string;
  bullets?: string[];
  linkLabel?: string;
  linkUrl?: string;
}

export type BillingCycle = "one_time" | "monthly";

export interface PricingItem {
  id: string;
  name: string;
  description: string;
  unitPriceCents: number; // non-negative integer cents
  billingCycle: BillingCycle;
  isOptional: boolean;
  selectedByDefault: boolean;
  quantity: number;
  minQty: number;
  maxQty: number;
  allowQuantityChange: boolean;
}

export interface ItemSelectionInput {
  itemId: string;
  selected: boolean;
  quantity: number;
}

export interface ComputedLineItem {
  id: string;
  name: string;
  description: string;
  unitPriceCents: number;
  billingCycle: BillingCycle;
  isOptional: boolean;
  quantity: number;
  lineTotalCents: number;
}

export interface PricingSummary {
  currency: string;
  selectedItems: ComputedLineItem[];
  oneTimeSubtotalCents: number;
  monthlySubtotalCents: number;
  subtotalCents: number;
  taxBps: number; // basis points, e.g. 825 = 8.25%, 0..10000
  taxCents: number;
  totalCents: number;
  depositPercent: number; // integer 0..100
  depositCents: number;
  balanceDueLaterCents: number;
}

export type SignatureType = "drawn" | "typed";

export interface AcceptanceReceipt {
  id: string;
  proposalId: string;
  proposalSlug: string;
  proposalTitle: string;
  currency: string;
  signerName: string;
  signerEmail: string;
  signerTitle: string;
  signerCompany: string;
  signatureType: SignatureType;
  signatureData: string; // PNG data URI for drawn, plain text for typed
  signatureSha256: string;
  selectedItems: ComputedLineItem[];
  oneTimeSubtotalCents: number;
  monthlySubtotalCents: number;
  subtotalCents: number;
  taxBps: number;
  taxCents: number;
  totalCents: number;
  depositPercent: number;
  depositCents: number;
  balanceDueLaterCents: number;
  acceptedAt: string; // ISO-8601 UTC
  ipAddress: string;
  userAgent: string;
  canonicalPayload: string;
  receiptHash: string; // SHA-256 hex
  paidAt: string | null;
  paymentProvider: "stripe" | "simulator" | null;
  paymentReference: string | null;
  paidAmountCents: number | null;
}

export interface ProposalView {
  id: string;
  proposalId: string;
  viewedAt: string;
  viewerAgent: string;
  viewerIpHash: string;
}

export interface CheckoutSessionRecord {
  id: string;
  proposalId: string;
  receiptId: string;
  provider: "stripe" | "simulator";
  externalSessionId: string;
  amountCents: number;
  currency: string;
  status: "open" | "completed" | "expired";
  checkoutUrl: string;
  createdAt: string;
  completedAt: string | null;
}

export interface Proposal {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  agencyName: string;
  agencyEmail: string;
  agencyWebsite: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  coverAccent: CoverAccent;
  currency: string;
  taxBps: number; // 0..10000
  depositPercent: number; // 0..100
  validUntil: string | null; // YYYY-MM-DD
  status: ProposalStatus;
  blocks: ContentBlock[];
  pricingItems: PricingItem[];
  viewCount: number;
  lastViewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  receipt: AcceptanceReceipt | null;
}

export interface DashboardMetrics {
  totalProposals: number;
  pipelineValueCents: number;
  signedValueCents: number;
  depositsCollectedCents: number;
  acceptanceRatePercent: number;
  totalViews: number;
  statusCounts: Record<ProposalStatus, number>;
  recentViews: Array<{
    id: string;
    proposalId: string;
    proposalTitle: string;
    proposalSlug: string;
    clientCompany: string;
    viewedAt: string;
    viewerAgent: string;
  }>;
}
