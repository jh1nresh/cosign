"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CheckoutSessionRecord,
  ItemSelectionInput,
  Proposal,
  SignatureType,
} from "@/lib/types";
import {
  calculateProposalTotals,
  defaultSelectionsForItems,
  formatCentsExact,
  formatTaxBps,
} from "@/lib/pricing";
import {
  ACCENT_THEMES,
  STATUS_STYLES,
  formatArchitecturalEyebrow,
  stripTrailingPeriod,
} from "@/lib/accents";
import { sanitizeUrlForHref } from "@/lib/sanitize";
import { SignaturePad } from "./SignaturePad";
import { CosignLogo } from "./CosignLogo";

interface ProposalClientViewProps {
  initialProposal: Proposal;
  stripeMode: "live" | "simulator";
  showBrandingBadge: boolean;
  initialCheckoutSessionId?: string | null;
}

export function ProposalClientView({
  initialProposal,
  stripeMode,
  showBrandingBadge,
  initialCheckoutSessionId = null,
}: ProposalClientViewProps) {
  const [proposal, setProposal] = useState<Proposal>(initialProposal);
  const [selections, setSelections] = useState<ItemSelectionInput[]>(() =>
    defaultSelectionsForItems(initialProposal.pricingItems)
  );

  // Signer form state
  const [signerName, setSignerName] = useState(initialProposal.clientName || "");
  const [signerEmail, setSignerEmail] = useState(initialProposal.clientEmail || "");
  const [signerTitle, setSignerTitle] = useState("");
  const [signerCompany, setSignerCompany] = useState(
    initialProposal.clientCompany || ""
  );
  const [signatureType, setSignatureType] = useState<SignatureType>("drawn");
  const [signatureData, setSignatureData] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  // Checkout & Simulator state
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [simulatorSession, setSimulatorSession] =
    useState<CheckoutSessionRecord | null>(null);
  const [simulatingPayment, setSimulatingPayment] = useState(false);

  const viewRecordedRef = useRef(false);

  // Record a real timestamped client view on mount
  useEffect(() => {
    if (viewRecordedRef.current) return;
    viewRecordedRef.current = true;
    fetch(`/api/proposals/${encodeURIComponent(proposal.slug)}/view`, {
      method: "POST",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.status) {
          setProposal((prev) => ({
            ...prev,
            viewCount: data.viewCount ?? prev.viewCount + 1,
            status: data.status,
          }));
        }
      })
      .catch(() => {
        // telemetry failure should never interrupt client reading
      });
  }, [proposal.slug]);

  // Load simulator session if deep-linked via ?checkout=<sessionId>
  useEffect(() => {
    if (!initialCheckoutSessionId || proposal.status === "paid") return;
    fetch(
      `/api/proposals/${encodeURIComponent(proposal.slug)}/checkout?sessionId=${encodeURIComponent(
        initialCheckoutSessionId
      )}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.session && data.session.status === "open") {
          setSimulatorSession(data.session);
        }
      })
      .catch(() => {});
  }, [initialCheckoutSessionId, proposal.slug, proposal.status]);

  const theme = ACCENT_THEMES[proposal.coverAccent] || ACCENT_THEMES.veridian;
  const statusStyle = STATUS_STYLES[proposal.status];
  const isLocked =
    proposal.status === "signed" ||
    proposal.status === "paid" ||
    Boolean(proposal.receipt);

  const liveSummary = useMemo(
    () =>
      calculateProposalTotals(
        proposal.pricingItems,
        selections,
        proposal.taxBps,
        proposal.depositPercent,
        proposal.currency
      ),
    [
      proposal.pricingItems,
      selections,
      proposal.taxBps,
      proposal.depositPercent,
      proposal.currency,
    ]
  );

  const toggleOptionalItem = (itemId: string) => {
    if (isLocked) return;
    setSelections((prev) =>
      prev.map((s) => (s.itemId === itemId ? { ...s, selected: !s.selected } : s))
    );
  };

  const adjustItemQty = (
    itemId: string,
    delta: number,
    minQty: number,
    maxQty: number
  ) => {
    if (isLocked) return;
    setSelections((prev) =>
      prev.map((s) => {
        if (s.itemId !== itemId) return s;
        const nextQty = Math.max(minQty, Math.min(maxQty, s.quantity + delta));
        return { ...s, selected: true, quantity: nextQty };
      })
    );
  };

  const handleAcceptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAcceptError(null);

    if (!signerName.trim()) {
      setAcceptError("Enter your full legal name");
      return;
    }
    if (!signerEmail.trim()) {
      setAcceptError("Enter your work email address");
      return;
    }
    if (!signatureData.trim()) {
      setAcceptError(
        signatureType === "drawn"
          ? "Draw your signature above the line"
          : "Type your legal signature"
      );
      return;
    }
    if (!acceptedTerms) {
      setAcceptError("Confirm authorization before signing");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/proposals/${encodeURIComponent(proposal.slug)}/accept`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            signerName: signerName.trim(),
            signerEmail: signerEmail.trim(),
            signerTitle: signerTitle.trim(),
            signerCompany: signerCompany.trim(),
            signatureType,
            signatureData,
            acceptedTerms,
            selections,
            expectedTotalCents: liveSummary.totalCents,
            expectedDepositCents: liveSummary.depositCents,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setAcceptError(data.error || "Could not complete signature");
        return;
      }

      setProposal((prev) => ({
        ...prev,
        status: "signed",
        receipt: data.receipt,
      }));
    } catch {
      setAcceptError("Network error while submitting acceptance");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartDepositCheckout = async () => {
    setCheckoutError(null);
    setCheckoutLoading(true);
    try {
      const res = await fetch(
        `/api/proposals/${encodeURIComponent(proposal.slug)}/checkout`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || "Failed to initiate deposit checkout");
        return;
      }
      const session = data.session as CheckoutSessionRecord;
      if (session.provider === "stripe") {
        window.location.href = session.checkoutUrl;
      } else {
        setSimulatorSession(session);
      }
    } catch {
      setCheckoutError("Network error while creating checkout session");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleCompleteSimulatedPayment = async () => {
    if (!simulatorSession) return;
    setSimulatingPayment(true);
    setCheckoutError(null);
    try {
      const res = await fetch(
        `/api/proposals/${encodeURIComponent(proposal.slug)}/checkout/simulate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: simulatorSession.id }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || "Simulated payment failed");
        return;
      }
      setProposal((prev) => ({
        ...prev,
        status: "paid",
        receipt: data.receipt,
      }));
      setSimulatorSession(null);
    } catch {
      setCheckoutError("Network error while completing test payment");
    } finally {
      setSimulatingPayment(false);
    }
  };

  const safeAgencyWebsite = sanitizeUrlForHref(proposal.agencyWebsite);
  const totals = proposal.receipt ?? liveSummary;

  return (
    <div className="min-h-screen bg-[#161513] text-[#EFE9DE]">
      {/* Quiet Studio Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[#EFE9DE]/[0.08] bg-[#161513]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[920px] items-center justify-between px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center justify-center rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/60"
              title="Cosign Home"
            >
              <CosignLogo size={28} tone="dark" framed />
            </Link>
            <div className="flex min-w-0 items-center gap-2 text-[13px]">
              <span className="truncate font-medium text-[#EFE9DE]">
                {proposal.agencyName}
              </span>
              <span className="text-[#EFE9DE]/20">/</span>
              <span className="truncate text-[#AAA398]">
                {proposal.clientCompany}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <span
              className={`inline-flex items-center gap-2 text-[12px] font-medium ${statusStyle.textDark}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotDark}`} />
              {statusStyle.label}
            </span>

            {isLocked && proposal.receipt ? (
              <Link
                href={`/p/${proposal.slug}/receipt`}
                className="inline-flex h-8 items-center gap-2 rounded-[8px] border border-[#EFE9DE]/[0.12] bg-[#262421] px-3 text-[13px] font-medium text-[#EFE9DE] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2F2C28]"
              >
                <FileCheck2 className="h-4 w-4 text-[#AAA398]" strokeWidth={1.5} />
                Signed receipt
              </Link>
            ) : (
              <a
                href="#investment"
                className="inline-flex h-8 items-center gap-2 rounded-[8px] bg-[#EFE9DE] px-3 text-[13px] font-medium text-[#161513] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#E4DDD0] active:scale-[0.98]"
              >
                Review and sign
                <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Tactile Warm Paper Monograph Sheet resting on Warm Charcoal studio desk */}
      <div className="mx-auto max-w-[920px] px-4 py-8 sm:px-6 sm:py-12">
        <article className="overflow-hidden rounded-[16px] border border-[#EFE9DE]/[0.12] bg-[#FDFBF7] text-[#1F1B16] shadow-[0_28px_72px_rgba(0,0,0,0.48)]">
          {/* Monograph Cover Header */}
          <div className="border-b border-[#1F1B16]/[0.08] bg-[#F7F4EE] px-6 py-10 sm:px-12 sm:py-14">
            <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
              <span className="inline-flex items-center gap-2">
                <CosignLogo size={16} tone="light" className="shrink-0" />
                <span>Proposal · {proposal.slug}</span>
              </span>
              {proposal.validUntil && (
                <span>Valid through {proposal.validUntil}</span>
              )}
            </div>

            <h1 className="mt-5 max-w-3xl font-editorial text-[36px] leading-[1.08] font-normal tracking-[-0.025em] text-[#1F1B16] sm:text-[48px]">
              {stripTrailingPeriod(proposal.title)}
            </h1>

            {proposal.subtitle && (
              <p className="mt-4 max-w-2xl text-[16px] leading-[26px] text-[#5E554A] sm:text-[18px] sm:leading-[28px]">
                {stripTrailingPeriod(proposal.subtitle)}
              </p>
            )}

            {/* Signature architectural baseline rule */}
            <div
              className="mt-10 h-px w-full"
              style={{ backgroundColor: theme.ruleColor }}
            />

            {/* Cover Metadata Grid */}
            <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
              <div>
                <p className="text-[12px] tracking-[0.01em] text-[#7B7266]">
                  Prepared for
                </p>
                <p className="mt-1 text-[14px] font-medium text-[#1F1B16]">
                  {proposal.clientName}
                </p>
                <p className="text-[13px] text-[#5E554A]">
                  {proposal.clientCompany}
                </p>
              </div>

              <div>
                <p className="text-[12px] tracking-[0.01em] text-[#7B7266]">
                  Issued by
                </p>
                <p className="mt-1 text-[14px] font-medium text-[#1F1B16]">
                  {proposal.agencyName}
                </p>
                {safeAgencyWebsite ? (
                  <a
                    href={safeAgencyWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[13px] text-[#5E554A] underline decoration-[#1F1B16]/25 underline-offset-4 transition-colors duration-150 hover:text-[#1F1B16]"
                  >
                    {proposal.agencyEmail ||
                      safeAgencyWebsite.replace(/^https?:\/\//, "")}
                    <ArrowUpRight className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
                  </a>
                ) : (
                  <p className="text-[13px] text-[#5E554A]">
                    {proposal.agencyEmail}
                  </p>
                )}
              </div>

              <div>
                <p className="text-[12px] tracking-[0.01em] text-[#7B7266]">
                  Estimated scope
                </p>
                <p className="mt-1 font-mono text-[15px] font-medium tabular-nums text-[#1F1B16]">
                  {formatCentsExact(totals.totalCents, proposal.currency)}
                </p>
                <p className="text-[13px] text-[#5E554A]">
                  {proposal.depositPercent}% acceptance deposit
                </p>
              </div>

              <div>
                <p className="text-[12px] tracking-[0.01em] text-[#7B7266]">
                  Status
                </p>
                <p className={`mt-1 text-[14px] font-medium ${statusStyle.textPaper}`}>
                  {statusStyle.label}
                </p>
                <p className="font-mono text-[12px] text-[#7B7266]">
                  {proposal.receipt
                    ? `Sealed ${proposal.receipt.acceptedAt.slice(0, 10)}`
                    : "Interactive pricing open"}
                </p>
              </div>
            </div>
          </div>

          {/* Main Monograph Content Body */}
          <main className="space-y-12 px-6 py-10 sm:px-12 sm:py-14">
            {/* Editorial Narrative Blocks */}
            <div className="space-y-12">
              {proposal.blocks.map((block) => {
                const safeLink = sanitizeUrlForHref(block.linkUrl);
                return (
                  <section
                    key={block.id}
                    className="border-b border-[#1F1B16]/[0.08] pb-12 last:border-b-0 last:pb-0"
                  >
                    {block.eyebrow && (
                      <p className="font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
                        {formatArchitecturalEyebrow(block.eyebrow)}
                      </p>
                    )}
                    <h2 className="mt-2 font-editorial text-[26px] leading-[1.2] font-normal tracking-[-0.015em] text-[#1F1B16] sm:text-[30px]">
                      {stripTrailingPeriod(block.heading)}
                    </h2>
                    {block.body && (
                      <p className="mt-4 whitespace-pre-line text-[15px] leading-[26px] text-[#5E554A]">
                        {block.body}
                      </p>
                    )}
                    {block.bullets && block.bullets.length > 0 && (
                      <ul className="mt-6 divide-y divide-[#1F1B16]/[0.08] rounded-[12px] border border-[#1F1B16]/[0.08] bg-[#F7F4EE]/60">
                        {block.bullets.map((bullet, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-4 px-5 py-4 text-[14px] leading-6 text-[#1F1B16]"
                          >
                            <span className="mt-0.5 w-6 shrink-0 font-mono text-[12px] tabular-nums text-[#7B7266]">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {safeLink && (
                      <div className="mt-5">
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-[14px] font-medium text-[#1F1B16] underline decoration-[#1F1B16]/25 underline-offset-4 transition-colors duration-150 hover:decoration-[#1F1B16]"
                        >
                          {block.linkLabel || safeLink}
                          <ExternalLink className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
                        </a>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* Interactive Scope & Investment Table */}
            <section
              id="investment"
              className="scroll-mt-20 border-t border-[#1F1B16]/[0.12] pt-12"
            >
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
                    Investment and scope
                  </p>
                  <h2 className="mt-2 font-editorial text-[28px] leading-[1.16] font-normal tracking-[-0.015em] text-[#1F1B16] sm:text-[32px]">
                    {isLocked
                      ? "Locked agreement investment"
                      : "Select scope and optional add-ons"}
                  </h2>
                </div>
                {isLocked ? (
                  <span className="inline-flex items-center gap-2 font-mono text-[12px] text-[#15803D]">
                    <Lock className="h-4 w-4" strokeWidth={1.5} />
                    Cryptographically locked
                  </span>
                ) : (
                  <span className="font-mono text-[12px] text-[#7B7266]">
                    Verified in integer cents
                  </span>
                )}
              </div>

              <div className="mt-6 overflow-hidden rounded-[12px] border border-[#1F1B16]/[0.10] bg-[#FDFBF7]">
                {isLocked && proposal.receipt ? (
                  <div className="divide-y divide-[#1F1B16]/[0.08]">
                    {proposal.receipt.selectedItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-4 px-6 py-5"
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] bg-[#1F1B16] text-[#FDFBF7]">
                            <Check className="h-4 w-4" strokeWidth={1.5} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-[15px] font-medium text-[#1F1B16]">
                                {item.name}
                              </span>
                              {item.quantity > 1 && (
                                <span className="font-mono text-[12px] tabular-nums text-[#7B7266]">
                                  Qty {item.quantity} ×{" "}
                                  {formatCentsExact(
                                    item.unitPriceCents,
                                    proposal.currency
                                  )}
                                </span>
                              )}
                              {item.billingCycle === "monthly" && (
                                <span className="text-[12px] text-[#7B7266]">
                                  Monthly
                                </span>
                              )}
                            </div>
                            {item.description && (
                              <p className="mt-1 text-[14px] leading-6 text-[#5E554A]">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 font-mono text-[15px] font-medium tabular-nums text-[#1F1B16]">
                          {formatCentsExact(item.lineTotalCents, proposal.currency)}
                          {item.billingCycle === "monthly" && (
                            <span className="text-[12px] font-normal text-[#7B7266]">
                              /mo
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-[#1F1B16]/[0.08]">
                    {proposal.pricingItems.map((item) => {
                      const sel = selections.find((s) => s.itemId === item.id) ?? {
                        itemId: item.id,
                        selected: !item.isOptional || item.selectedByDefault,
                        quantity: item.quantity,
                      };
                      const lineTotal = item.unitPriceCents * sel.quantity;

                      return (
                        <div
                          key={item.id}
                          className={`flex flex-col justify-between gap-4 px-6 py-5 transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] sm:flex-row sm:items-start ${
                            sel.selected ? "opacity-100" : "bg-[#F7F4EE]/50 opacity-55"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {item.isOptional ? (
                              <button
                                type="button"
                                aria-label={`Select optional item ${item.name}`}
                                onClick={() => toggleOptionalItem(item.id)}
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/40 ${
                                  sel.selected
                                    ? "border-[#1F1B16] bg-[#1F1B16] text-[#FDFBF7]"
                                    : "border-[#1F1B16]/25 bg-[#FDFBF7] hover:border-[#1F1B16]"
                                }`}
                              >
                                {sel.selected && (
                                  <Check className="h-4 w-4" strokeWidth={1.5} />
                                )}
                              </button>
                            ) : (
                              <div
                                title="Included base scope"
                                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[#1F1B16]/[0.10] bg-[#EFE9DF] text-[#7B7266]"
                              >
                                <Lock className="h-4 w-4 p-0.5" strokeWidth={1.5} />
                              </div>
                            )}

                            <div>
                              <div className="flex flex-wrap items-baseline gap-2">
                                <h3 className="text-[15px] font-medium text-[#1F1B16]">
                                  {item.name}
                                </h3>
                                <span className="text-[12px] text-[#7B7266]">
                                  {item.isOptional ? "Optional" : "Included"}
                                  {item.billingCycle === "monthly"
                                    ? " · Monthly"
                                    : ""}
                                </span>
                              </div>
                              {item.description && (
                                <p className="mt-1 text-[14px] leading-6 text-[#5E554A]">
                                  {item.description}
                                </p>
                              )}

                              {item.allowQuantityChange && (
                                <div className="mt-3 flex flex-wrap items-center gap-3">
                                  <span className="text-[12px] text-[#7B7266]">
                                    Quantity ({item.minQty}–{item.maxQty})
                                  </span>
                                  <div className="inline-flex h-8 items-center gap-2 rounded-[6px] border border-[#1F1B16]/[0.12] bg-[#F7F4EE] px-2">
                                    <button
                                      type="button"
                                      aria-label={`Decrease quantity for ${item.name}`}
                                      onClick={() =>
                                        adjustItemQty(
                                          item.id,
                                          -1,
                                          item.minQty,
                                          item.maxQty
                                        )
                                      }
                                      disabled={sel.quantity <= item.minQty}
                                      className="flex h-6 w-6 items-center justify-center text-[#5E554A] transition-colors duration-150 hover:text-[#1F1B16] disabled:opacity-30"
                                    >
                                      <Minus className="h-4 w-4" strokeWidth={1.5} />
                                    </button>
                                    <span className="min-w-6 text-center font-mono text-[13px] font-medium tabular-nums text-[#1F1B16]">
                                      {sel.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Increase quantity for ${item.name}`}
                                      onClick={() =>
                                        adjustItemQty(
                                          item.id,
                                          1,
                                          item.minQty,
                                          item.maxQty
                                        )
                                      }
                                      disabled={sel.quantity >= item.maxQty}
                                      className="flex h-6 w-6 items-center justify-center text-[#5E554A] transition-colors duration-150 hover:text-[#1F1B16] disabled:opacity-30"
                                    >
                                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                                    </button>
                                  </div>
                                  <span className="font-mono text-[12px] tabular-nums text-[#7B7266]">
                                    {formatCentsExact(
                                      item.unitPriceCents,
                                      proposal.currency
                                    )}{" "}
                                    each
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 text-right font-mono text-[15px] font-medium tabular-nums text-[#1F1B16]">
                            {formatCentsExact(lineTotal, proposal.currency)}
                            {item.billingCycle === "monthly" && (
                              <span className="text-[12px] font-normal text-[#7B7266]">
                                /mo
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Ledger Totals Footer */}
                <div className="border-t border-[#1F1B16]/[0.08] bg-[#F7F4EE] px-6 py-6">
                  <div className="ml-auto max-w-md space-y-3 text-[14px]">
                    <div className="flex justify-between text-[#5E554A]">
                      <span>One-time scope subtotal</span>
                      <span className="font-mono tabular-nums text-[#1F1B16]">
                        {formatCentsExact(
                          totals.oneTimeSubtotalCents,
                          proposal.currency
                        )}
                      </span>
                    </div>
                    {totals.monthlySubtotalCents > 0 && (
                      <div className="flex justify-between text-[#5E554A]">
                        <span>First month recurring retainer</span>
                        <span className="font-mono tabular-nums text-[#1F1B16]">
                          {formatCentsExact(
                            totals.monthlySubtotalCents,
                            proposal.currency
                          )}
                          /mo
                        </span>
                      </div>
                    )}
                    {totals.taxBps > 0 && (
                      <div className="flex justify-between text-[#5E554A]">
                        <span>Tax ({formatTaxBps(totals.taxBps)})</span>
                        <span className="font-mono tabular-nums text-[#1F1B16]">
                          {formatCentsExact(totals.taxCents, proposal.currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[#1F1B16]/[0.10] pt-3 text-[15px] font-medium text-[#1F1B16]">
                      <span>Total contract value</span>
                      <span className="font-mono text-[16px] tabular-nums">
                        {formatCentsExact(totals.totalCents, proposal.currency)}
                      </span>
                    </div>
                    <div className="h-px w-full bg-[#C9A66B]/60" />
                    <div className="flex items-baseline justify-between pt-1">
                      <div>
                        <p className="text-[14px] font-medium text-[#1F1B16]">
                          Due on signing ({totals.depositPercent}% deposit)
                        </p>
                        <p className="text-[12px] text-[#7B7266]">
                          Remaining balance{" "}
                          <span className="font-mono tabular-nums">
                            {formatCentsExact(
                              totals.balanceDueLaterCents,
                              proposal.currency
                            )}
                          </span>{" "}
                          invoiced later
                        </p>
                      </div>
                      <span className="font-mono text-[22px] font-medium tabular-nums text-[#8C6A2E]">
                        {formatCentsExact(totals.depositCents, proposal.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* E-Signature Acceptance OR Post-Sign Receipt & Deposit Checkout */}
            <section
              id="accept"
              className="scroll-mt-20 border-t border-[#1F1B16]/[0.12] pt-12"
            >
              {isLocked && proposal.receipt ? (
                <div className="overflow-hidden rounded-[12px] border border-[#1F1B16]/[0.12] bg-[#F7F4EE]">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1F1B16]/[0.08] px-6 py-5">
                    <div className="flex items-start gap-3">
                      <CheckCircle2
                        className="mt-1 h-4 w-4 shrink-0 text-[#15803D]"
                        strokeWidth={1.5}
                      />
                      <div>
                        <h3 className="font-editorial text-[24px] leading-tight font-normal text-[#1F1B16]">
                          {proposal.status === "paid"
                            ? "Agreement signed and deposit paid"
                            : "Agreement cryptographically signed"}
                        </h3>
                        <p className="mt-1 text-[13px] text-[#5E554A]">
                          Accepted by {proposal.receipt.signerName} (
                          {proposal.receipt.signerEmail}) on{" "}
                          {new Date(proposal.receipt.acceptedAt).toLocaleString(
                            "en-US",
                            {
                              dateStyle: "medium",
                              timeStyle: "short",
                            }
                          )}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/p/${proposal.slug}/receipt`}
                      className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#1F1B16]/[0.14] bg-[#FDFBF7] px-4 text-[13px] font-medium text-[#1F1B16] transition-colors duration-150 hover:bg-[#EFE9DF]"
                    >
                      <FileCheck2 className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
                      Printable receipt
                    </Link>
                  </div>

                  <div className="space-y-6 p-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-[8px] border border-[#1F1B16]/[0.08] bg-[#FDFBF7] p-4">
                        <p className="text-[12px] text-[#7B7266]">
                          Captured signature
                        </p>
                        <div className="mt-3 flex min-h-16 items-center border-b border-[#1F1B16]/[0.12] pb-2">
                          {proposal.receipt.signatureType === "drawn" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={proposal.receipt.signatureData}
                              alt={`Signature of ${proposal.receipt.signerName}`}
                              className="max-h-16 object-contain"
                            />
                          ) : (
                            <span className="font-editorial text-[28px] font-normal tracking-[-0.01em] text-[#1F1B16]">
                              {proposal.receipt.signatureData}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-[12px] text-[#5E554A]">
                          {proposal.receipt.signerName}
                          {proposal.receipt.signerTitle
                            ? ` · ${proposal.receipt.signerTitle}`
                            : ""}
                          {proposal.receipt.signerCompany
                            ? `, ${proposal.receipt.signerCompany}`
                            : ""}
                        </p>
                      </div>

                      <div className="rounded-[8px] border border-[#1F1B16]/[0.08] bg-[#FDFBF7] p-4">
                        <p className="text-[12px] text-[#7B7266]">
                          SHA-256 acceptance seal
                        </p>
                        <p className="mt-3 break-all font-mono text-[12px] leading-relaxed text-[#1F1B16]">
                          {proposal.receipt.receiptHash}
                        </p>
                        <p className="mt-3 flex items-center gap-2 text-[12px] text-[#5E554A]">
                          <ShieldCheck
                            className="h-4 w-4 shrink-0 text-[#8C6A2E]"
                            strokeWidth={1.5}
                          />
                          Scope and totals locked against post-sign edits
                        </p>
                      </div>
                    </div>

                    {/* Deposit Payment CTA or Paid Confirmation */}
                    {proposal.status === "paid" && proposal.receipt.paidAt ? (
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#16A34A]/25 bg-[#FDFBF7] px-5 py-4">
                        <div className="flex items-start gap-3">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]"
                            strokeWidth={1.5}
                          />
                          <div>
                            <p className="text-[14px] font-medium text-[#1F1B16]">
                              Deposit paid:{" "}
                              <span className="font-mono tabular-nums text-[#15803D]">
                                {formatCentsExact(
                                  proposal.receipt.paidAmountCents ??
                                    proposal.receipt.depositCents,
                                  proposal.currency
                                )}
                              </span>
                            </p>
                            <p className="mt-1 font-mono text-[12px] text-[#7B7266]">
                              Ref {proposal.receipt.paymentReference} ·{" "}
                              {proposal.receipt.paymentProvider}
                            </p>
                          </div>
                        </div>
                        <Link
                          href={`/p/${proposal.slug}/receipt`}
                          className="inline-flex h-9 items-center rounded-[8px] bg-[#1F1B16] px-4 text-[13px] font-medium text-[#FDFBF7] transition-colors duration-150 hover:bg-[#322C24]"
                        >
                          Open printable receipt
                        </Link>
                      </div>
                    ) : (
                      proposal.receipt.depositCents > 0 && (
                        <div className="rounded-[8px] border border-[#C9A66B]/45 bg-[#FDFBF7] p-5">
                          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                            <div>
                              <p className="font-mono text-[12px] text-[#8C6A2E]">
                                Final step · Deposit checkout
                              </p>
                              <h4 className="mt-1 text-[16px] font-medium text-[#1F1B16]">
                                Complete{" "}
                                <span className="font-mono tabular-nums">
                                  {formatCentsExact(
                                    proposal.receipt.depositCents,
                                    proposal.currency
                                  )}
                                </span>{" "}
                                acceptance deposit
                              </h4>
                              <p className="mt-1 text-[13px] text-[#5E554A]">
                                {stripeMode === "live"
                                  ? "Secure Stripe Checkout for the exact locked deposit amount"
                                  : "Stripe test-mode simulator active locally"}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={handleStartDepositCheckout}
                              disabled={checkoutLoading}
                              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[8px] bg-[#1F1B16] px-5 text-[14px] font-medium text-[#FDFBF7] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#322C24] active:scale-[0.98] disabled:opacity-50"
                            >
                              <CreditCard className="h-4 w-4" strokeWidth={1.5} />
                              {checkoutLoading
                                ? "Opening checkout…"
                                : `Pay ${formatCentsExact(
                                    proposal.receipt.depositCents,
                                    proposal.currency
                                  )} deposit`}
                            </button>
                          </div>
                          {checkoutError && (
                            <p className="mt-3 text-[13px] text-[#DC2626]">
                              {checkoutError}
                            </p>
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleAcceptSubmit}
                  className="overflow-hidden rounded-[12px] border border-[#1F1B16]/[0.10] bg-[#F7F4EE]"
                >
                  <div className="border-b border-[#1F1B16]/[0.08] px-6 py-6">
                    <p className="font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
                      Acceptance and e-signature
                    </p>
                    <h2 className="mt-2 font-editorial text-[28px] leading-[1.16] font-normal tracking-[-0.015em] text-[#1F1B16]">
                      Approve scope and execute agreement
                    </h2>
                    <p className="mt-2 text-[14px] leading-6 text-[#5E554A]">
                      Signing locks your selected scope (
                      <span className="font-mono font-medium tabular-nums text-[#1F1B16]">
                        {formatCentsExact(
                          liveSummary.totalCents,
                          proposal.currency
                        )}
                      </span>
                      ) into a SHA-256 receipt and opens{" "}
                      {proposal.depositPercent}% deposit checkout (
                      <span className="font-mono font-medium tabular-nums text-[#8C6A2E]">
                        {formatCentsExact(
                          liveSummary.depositCents,
                          proposal.currency
                        )}
                      </span>
                      ).
                    </p>
                  </div>

                  <div className="space-y-6 p-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-[13px] font-medium text-[#1F1B16]">
                          Full legal name
                        </label>
                        <input
                          type="text"
                          required
                          value={signerName}
                          onChange={(e) => setSignerName(e.target.value)}
                          placeholder="Elena Vance"
                          className="mt-2 h-10 w-full rounded-[8px] border border-[#1F1B16]/[0.14] bg-[#FDFBF7] px-3 text-[14px] text-[#1F1B16] placeholder:text-[#7B7266]/60 focus:border-[#8C6A2E] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-[#1F1B16]">
                          Work email
                        </label>
                        <input
                          type="email"
                          required
                          value={signerEmail}
                          onChange={(e) => setSignerEmail(e.target.value)}
                          placeholder="elena@kestrellabs.io"
                          className="mt-2 h-10 w-full rounded-[8px] border border-[#1F1B16]/[0.14] bg-[#FDFBF7] px-3 text-[14px] text-[#1F1B16] placeholder:text-[#7B7266]/60 focus:border-[#8C6A2E] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-[#1F1B16]">
                          Title or role
                        </label>
                        <input
                          type="text"
                          value={signerTitle}
                          onChange={(e) => setSignerTitle(e.target.value)}
                          placeholder="VP of Marketing"
                          className="mt-2 h-10 w-full rounded-[8px] border border-[#1F1B16]/[0.14] bg-[#FDFBF7] px-3 text-[14px] text-[#1F1B16] placeholder:text-[#7B7266]/60 focus:border-[#8C6A2E] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-[#1F1B16]">
                          Company
                        </label>
                        <input
                          type="text"
                          value={signerCompany}
                          onChange={(e) => setSignerCompany(e.target.value)}
                          placeholder="Kestrel Labs"
                          className="mt-2 h-10 w-full rounded-[8px] border border-[#1F1B16]/[0.14] bg-[#FDFBF7] px-3 text-[14px] text-[#1F1B16] placeholder:text-[#7B7266]/60 focus:border-[#8C6A2E] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-2 block text-[13px] font-medium text-[#1F1B16]">
                        Signature
                      </label>
                      <SignaturePad
                        signatureType={signatureType}
                        onSignatureTypeChange={setSignatureType}
                        signatureData={signatureData}
                        onSignatureDataChange={setSignatureData}
                        defaultTypedName={signerName}
                        disabled={submitting}
                      />
                    </div>

                    <label className="flex cursor-pointer items-start gap-3 rounded-[8px] border border-[#1F1B16]/[0.10] bg-[#FDFBF7] p-4">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-1 h-4 w-4 rounded-[4px] border-[#1F1B16]/25 accent-[#1F1B16]"
                      />
                      <span className="text-[13px] leading-5 text-[#5E554A]">
                        I am authorized to execute this agreement on behalf of{" "}
                        <span className="font-medium text-[#1F1B16]">
                          {signerCompany || proposal.clientCompany}
                        </span>
                        . I accept the selected scope totaling{" "}
                        <span className="font-mono font-medium tabular-nums text-[#1F1B16]">
                          {formatCentsExact(
                            liveSummary.totalCents,
                            proposal.currency
                          )}
                        </span>{" "}
                        and agree to the engagement terms and{" "}
                        {proposal.depositPercent}% acceptance deposit.
                      </span>
                    </label>

                    {acceptError && (
                      <div className="rounded-[8px] border border-[#DC2626]/25 bg-[#DC2626]/[0.06] px-4 py-3 text-[13px] text-[#DC2626]">
                        {acceptError}
                      </div>
                    )}

                    <div className="flex flex-col justify-between gap-4 border-t border-[#1F1B16]/[0.08] pt-5 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-2 text-[12px] text-[#7B7266]">
                        <ShieldCheck
                          className="h-4 w-4 shrink-0 text-[#8C6A2E]"
                          strokeWidth={1.5}
                        />
                        <span>
                          Records canonical SHA-256 digest, UTC timestamp, and
                          locked totals
                        </span>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[8px] px-5 text-[14px] font-medium text-[#FDFBF7] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 ${theme.buttonBg} ${theme.buttonHover}`}
                      >
                        {submitting
                          ? "Sealing agreement…"
                          : `Accept and sign (${formatCentsExact(
                              liveSummary.totalCents,
                              proposal.currency
                            )})`}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </section>
          </main>
        </article>

        {/* Quiet Footer Attribution (removable in Cloud Pro / ee/) */}
        {showBrandingBadge && (
          <footer className="no-print mt-8 flex items-center justify-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-[12px] text-[#8A847A] transition-colors duration-150 hover:text-[#EFE9DE]"
            >
              <CosignLogo size={20} tone="dark" framed className="shrink-0" />
              <span>Built with Cosign</span>
            </Link>
          </footer>
        )}
      </div>

      {/* Stripe Test-Mode Deposit Checkout Simulator Modal */}
      {simulatorSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-[16px] border border-[#EFE9DE]/[0.12] bg-[#1C1A18] text-[#EFE9DE] shadow-[0_28px_72px_rgba(0,0,0,0.6)]">
            <div className="flex items-center justify-between border-b border-[#EFE9DE]/[0.08] px-6 py-4">
              <div>
                <p className="font-mono text-[12px] text-[#C9A66B]">
                  Stripe test-mode simulator
                </p>
                <h3 className="mt-1 text-[16px] font-medium text-[#EFE9DE]">
                  Acceptance deposit checkout
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close checkout simulator"
                onClick={() => setSimulatorSession(null)}
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#8A847A] transition-colors duration-150 hover:bg-[#262421] hover:text-[#EFE9DE]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="rounded-[12px] border border-[#EFE9DE]/[0.08] bg-[#161513] p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[13px] text-[#AAA398]">
                    {proposal.title} ({proposal.depositPercent}% deposit)
                  </span>
                  <span className="font-mono text-[20px] font-medium tabular-nums text-[#C9A66B]">
                    {formatCentsExact(
                      simulatorSession.amountCents,
                      simulatorSession.currency
                    )}
                  </span>
                </div>
                <p className="mt-2 font-mono text-[12px] text-[#8A847A]">
                  Session {simulatorSession.externalSessionId}
                </p>
              </div>

              <div className="space-y-2 rounded-[12px] border border-[#EFE9DE]/[0.08] bg-[#262421]/60 p-4 text-[13px]">
                <p className="text-[12px] text-[#8A847A]">Simulated test card</p>
                <div className="flex items-center justify-between font-mono text-[14px] text-[#EFE9DE]">
                  <span>4242 •••• •••• 4242</span>
                  <span>12/29 · 424</span>
                </div>
                <p className="text-[12px] leading-5 text-[#AAA398]">
                  Dispatches an idempotent{" "}
                  <code className="font-mono text-[#EFE9DE]">
                    checkout.session.completed
                  </code>{" "}
                  event through the same server ledger as live Stripe webhooks.
                </p>
              </div>

              {checkoutError && (
                <p className="text-[13px] text-[#E5484D]">{checkoutError}</p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSimulatorSession(null)}
                  className="h-10 flex-1 rounded-[8px] border border-[#EFE9DE]/[0.12] bg-[#262421] px-4 text-[13px] font-medium text-[#EFE9DE] transition-colors duration-150 hover:bg-[#2F2C28]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={simulatingPayment}
                  onClick={handleCompleteSimulatedPayment}
                  className="h-10 flex-1 rounded-[8px] bg-[#EFE9DE] px-4 text-[13px] font-medium text-[#161513] transition-colors duration-150 hover:bg-[#E4DDD0] active:scale-[0.98] disabled:opacity-50"
                >
                  {simulatingPayment
                    ? "Processing…"
                    : `Pay ${formatCentsExact(
                        simulatorSession.amountCents,
                        simulatorSession.currency
                      )}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
