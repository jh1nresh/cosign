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
  formatCents,
  formatCentsExact,
  formatTaxBps,
} from "@/lib/pricing";
import { ACCENT_THEMES, STATUS_STYLES } from "@/lib/accents";
import { sanitizeUrlForHref } from "@/lib/sanitize";
import { SignaturePad } from "./SignaturePad";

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
    [proposal.pricingItems, selections, proposal.taxBps, proposal.depositPercent, proposal.currency]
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
      setAcceptError("Please enter your full legal name.");
      return;
    }
    if (!signerEmail.trim()) {
      setAcceptError("Please enter your work email address.");
      return;
    }
    if (!signatureData.trim()) {
      setAcceptError(
        signatureType === "drawn"
          ? "Please draw your signature on the pad above."
          : "Please type your legal signature."
      );
      return;
    }
    if (!acceptedTerms) {
      setAcceptError("Please check the acceptance confirmation box.");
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
        setAcceptError(data.error || "Could not complete signature.");
        return;
      }

      setProposal((prev) => ({
        ...prev,
        status: "signed",
        receipt: data.receipt,
      }));
    } catch {
      setAcceptError("Network error while submitting acceptance.");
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
        setCheckoutError(data.error || "Failed to initiate deposit checkout.");
        return;
      }
      const session = data.session as CheckoutSessionRecord;
      if (session.provider === "stripe") {
        window.location.href = session.checkoutUrl;
      } else {
        setSimulatorSession(session);
      }
    } catch {
      setCheckoutError("Network error while creating checkout session.");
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
        setCheckoutError(data.error || "Simulated payment failed.");
        return;
      }
      setProposal((prev) => ({
        ...prev,
        status: "paid",
        receipt: data.receipt,
      }));
      setSimulatorSession(null);
    } catch {
      setCheckoutError("Network error while completing test payment.");
    } finally {
      setSimulatingPayment(false);
    }
  };

  const safeAgencyWebsite = sanitizeUrlForHref(proposal.agencyWebsite);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Top Minimal Proposal Header */}
      <div className="no-print sticky top-0 z-30 border-b border-[#E5E0D8] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-7 w-7 items-center justify-center rounded-md bg-[#14532D] font-editorial text-sm font-medium text-[#FAF9F6]"
              title="Cosine Home"
            >
              C
            </Link>
            <div className="text-xs">
              <span className="font-semibold text-[#141413]">
                {proposal.agencyName}
              </span>
              <span className="mx-1.5 text-[#A8A29E]">/</span>
              <span className="text-[#57534E]">{proposal.clientCompany}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${statusStyle.badge}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
              {statusStyle.label}
            </span>
            {isLocked && proposal.receipt ? (
              <Link
                href={`/p/${proposal.slug}/receipt`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC4] bg-white px-3 py-1.5 text-xs font-semibold text-[#141413] transition hover:border-[#141413]"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                Signed Receipt
              </Link>
            ) : (
              <a
                href="#investment"
                className="inline-flex items-center gap-1 rounded-lg bg-[#141413] px-3 py-1.5 text-xs font-semibold text-[#FAF9F6] transition hover:bg-[#292524]"
              >
                Review &amp; Sign
                <ArrowDown className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Editorial Hero Cover */}
      <header className={`${theme.heroBg} ${theme.heroText} border-b border-black/10`}>
        <div className="mx-auto max-w-4xl px-6 py-16 sm:py-24">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 font-mono text-[11px] tracking-[0.14em] uppercase ${theme.badgeBg} ${theme.badgeText}`}
            >
              PROPOSAL · {proposal.slug.toUpperCase()}
            </span>
            {proposal.validUntil && (
              <span className={`font-mono text-xs ${theme.heroMuted}`}>
                Valid through {proposal.validUntil}
              </span>
            )}
          </div>

          <h1 className="mt-6 max-w-3xl font-editorial text-4xl leading-[1.08] font-normal tracking-tight sm:text-6xl">
            {proposal.title}
          </h1>
          {proposal.subtitle && (
            <p className={`mt-5 max-w-2xl text-base leading-relaxed sm:text-lg ${theme.heroMuted}`}>
              {proposal.subtitle}
            </p>
          )}

          {/* Architectural Cover Meta Grid */}
          <div className="mt-12 grid grid-cols-2 gap-6 border-t border-white/15 pt-8 sm:grid-cols-4">
            <div>
              <p className={`font-mono text-[10px] tracking-[0.16em] uppercase ${theme.heroMuted}`}>
                Prepared For
              </p>
              <p className="mt-1.5 text-sm font-semibold">{proposal.clientName}</p>
              <p className={`text-xs ${theme.heroMuted}`}>{proposal.clientCompany}</p>
            </div>
            <div>
              <p className={`font-mono text-[10px] tracking-[0.16em] uppercase ${theme.heroMuted}`}>
                Issued By
              </p>
              <p className="mt-1.5 text-sm font-semibold">{proposal.agencyName}</p>
              {safeAgencyWebsite ? (
                <a
                  href={safeAgencyWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 text-xs underline decoration-white/30 underline-offset-2 hover:decoration-white ${theme.heroMuted}`}
                >
                  {proposal.agencyEmail || safeAgencyWebsite.replace(/^https?:\/\//, "")}
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              ) : (
                <p className={`text-xs ${theme.heroMuted}`}>{proposal.agencyEmail}</p>
              )}
            </div>
            <div>
              <p className={`font-mono text-[10px] tracking-[0.16em] uppercase ${theme.heroMuted}`}>
                Estimated Scope
              </p>
              <p className="mt-1.5 font-mono text-base font-semibold tabular-nums">
                {formatCents(
                  proposal.receipt ? proposal.receipt.totalCents : liveSummary.totalCents,
                  proposal.currency
                )}
              </p>
              <p className={`text-xs ${theme.heroMuted}`}>
                {proposal.depositPercent}% acceptance deposit
              </p>
            </div>
            <div>
              <p className={`font-mono text-[10px] tracking-[0.16em] uppercase ${theme.heroMuted}`}>
                Agreement Status
              </p>
              <p className="mt-1.5 text-sm font-semibold">{statusStyle.label}</p>
              <p className={`text-xs ${theme.heroMuted}`}>
                {proposal.receipt
                  ? `Sealed ${proposal.receipt.acceptedAt.slice(0, 10)}`
                  : "Interactive pricing unlocked"}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Editorial Document Body */}
      <main className="mx-auto max-w-4xl space-y-16 px-6 py-16">
        {/* Content Blocks */}
        <div className="space-y-14">
          {proposal.blocks.map((block) => {
            const safeLink = sanitizeUrlForHref(block.linkUrl);
            return (
              <section
                key={block.id}
                className="border-b border-[#E5E0D8] pb-12 last:border-b-0"
              >
                {block.eyebrow && (
                  <p className="font-mono text-xs font-medium tracking-[0.16em] text-[#14532D] uppercase">
                    {block.eyebrow}
                  </p>
                )}
                <h2 className="mt-2.5 font-editorial text-3xl leading-snug font-normal tracking-tight text-[#141413]">
                  {block.heading}
                </h2>
                {block.body && (
                  <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-[#44403C]">
                    {block.body}
                  </p>
                )}
                {block.bullets && block.bullets.length > 0 && (
                  <ul className="mt-6 space-y-3">
                    {block.bullets.map((bullet, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 rounded-lg border border-[#EAE5DC] bg-white px-4 py-3 text-sm leading-relaxed text-[#292524]"
                      >
                        <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#14532D]/10 font-mono text-[10px] font-semibold text-[#14532D]">
                          {idx + 1}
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
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14532D] underline decoration-[#14532D]/30 underline-offset-4 hover:decoration-[#14532D]"
                    >
                      {block.linkLabel || safeLink}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Interactive Investment & Scope Selection Table */}
        <section id="investment" className="scroll-mt-20">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs font-medium tracking-[0.16em] text-[#14532D] uppercase">
                INVESTMENT &amp; SELECTABLE SCOPE
              </p>
              <h2 className="mt-2 font-editorial text-3xl font-normal tracking-tight text-[#141413]">
                {isLocked
                  ? "Locked Agreement Investment"
                  : "Customize your scope & optional add-ons"}
              </h2>
            </div>
            {isLocked ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-1 font-mono text-xs font-medium text-[#166534]">
                <Lock className="h-3.5 w-3.5" />
                Scope Cryptographically Locked
              </span>
            ) : (
              <span className="font-mono text-xs text-[#57534E]">
                All prices computed in exact integer cents
              </span>
            )}
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white shadow-xs">
            {isLocked && proposal.receipt ? (
              /* Locked Post-Signature Breakdown */
              <div className="divide-y divide-[#EFECE6]">
                {proposal.receipt.selectedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-4 px-6 py-5"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#14532D] text-white">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#141413]">
                            {item.name}
                          </span>
                          {item.quantity > 1 && (
                            <span className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[11px] text-[#57534E]">
                              Qty {item.quantity} × {formatCents(item.unitPriceCents, proposal.currency)}
                            </span>
                          )}
                          {item.billingCycle === "monthly" && (
                            <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] text-[#92400E]">
                              MONTHLY
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 text-sm text-[#57534E]">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-base font-semibold tabular-nums text-[#141413]">
                      {formatCents(item.lineTotalCents, proposal.currency)}
                      {item.billingCycle === "monthly" && (
                        <span className="text-xs font-normal text-[#78716C]">/mo</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Interactive Selectable Pricing Items */
              <div className="divide-y divide-[#EFECE6]">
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
                      className={`flex flex-col justify-between gap-4 px-6 py-5 transition sm:flex-row sm:items-start ${
                        sel.selected ? "bg-white" : "bg-[#FAF9F6]/60 opacity-65"
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        {item.isOptional ? (
                          <button
                            type="button"
                            aria-label={`Select optional item ${item.name}`}
                            onClick={() => toggleOptionalItem(item.id)}
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                              sel.selected
                                ? "border-[#14532D] bg-[#14532D] text-white"
                                : "border-[#C8C0B4] bg-white hover:border-[#14532D]"
                            }`}
                          >
                            {sel.selected && (
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                            )}
                          </button>
                        ) : (
                          <div
                            title="Required scope item"
                            className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#E5E0D8] bg-[#F2EFE9] text-[#57534E]"
                          >
                            <Lock className="h-3 w-3" />
                          </div>
                        )}

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-[#141413]">
                              {item.name}
                            </h3>
                            {item.isOptional ? (
                              <span className="rounded border border-[#E5E0D8] bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#57534E]">
                                OPTIONAL ADD-ON
                              </span>
                            ) : (
                              <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#14532D]">
                                INCLUDED
                              </span>
                            )}
                            {item.billingCycle === "monthly" && (
                              <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#92400E]">
                                RECURRING / MO
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
                              {item.description}
                            </p>
                          )}

                          {item.allowQuantityChange && (
                            <div className="mt-3 flex items-center gap-3">
                              <span className="font-mono text-[11px] text-[#57534E]">
                                Quantity ({item.minQty}–{item.maxQty}):
                              </span>
                              <div className="inline-flex items-center gap-2 rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-2 py-1">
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
                                  className="text-[#57534E] hover:text-[#141413] disabled:opacity-30"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-6 text-center font-mono text-xs font-semibold tabular-nums">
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
                                  className="text-[#57534E] hover:text-[#141413] disabled:opacity-30"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <span className="font-mono text-[11px] text-[#78716C]">
                                {formatCents(item.unitPriceCents, proposal.currency)} each
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono text-base font-semibold tabular-nums text-[#141413]">
                        {formatCents(lineTotal, proposal.currency)}
                        {item.billingCycle === "monthly" && (
                          <span className="text-xs font-normal text-[#78716C]">/mo</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ledger Totals Footer */}
            {(() => {
              const totals = proposal.receipt ?? liveSummary;
              return (
                <div className="border-t border-[#E5E0D8] bg-[#FAF9F6] px-6 py-6">
                  <div className="ml-auto max-w-md space-y-2.5 text-sm">
                    <div className="flex justify-between text-[#57534E]">
                      <span>One-Time Scope Subtotal</span>
                      <span className="font-mono tabular-nums text-[#141413]">
                        {formatCentsExact(totals.oneTimeSubtotalCents, proposal.currency)}
                      </span>
                    </div>
                    {totals.monthlySubtotalCents > 0 && (
                      <div className="flex justify-between text-[#57534E]">
                        <span>First Month Recurring Retainer</span>
                        <span className="font-mono tabular-nums text-[#141413]">
                          {formatCentsExact(totals.monthlySubtotalCents, proposal.currency)}/mo
                        </span>
                      </div>
                    )}
                    {totals.taxBps > 0 && (
                      <div className="flex justify-between text-[#57534E]">
                        <span>Tax ({formatTaxBps(totals.taxBps)})</span>
                        <span className="font-mono tabular-nums text-[#141413]">
                          {formatCentsExact(totals.taxCents, proposal.currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[#E5E0D8] pt-3 text-base font-semibold text-[#141413]">
                      <span>Total Contract Value</span>
                      <span className="font-mono text-lg tabular-nums">
                        {formatCentsExact(totals.totalCents, proposal.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between rounded-xl border border-[#14532D]/20 bg-[#ECFDF5] px-4 py-3 text-[#14532D]">
                      <div>
                        <p className="text-sm font-semibold">
                          Due on Signing ({totals.depositPercent}% Deposit)
                        </p>
                        <p className="text-xs text-[#166534]/80">
                          Remaining balance{" "}
                          {formatCentsExact(totals.balanceDueLaterCents, proposal.currency)}{" "}
                          invoiced later
                        </p>
                      </div>
                      <span className="font-mono text-xl font-bold tabular-nums">
                        {formatCentsExact(totals.depositCents, proposal.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

        {/* E-Signature Acceptance OR Post-Sign Deposit Checkout & Receipt */}
        <section id="accept" className="scroll-mt-20">
          {isLocked && proposal.receipt ? (
            <div className="overflow-hidden rounded-2xl border border-[#14532D]/30 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-[#14532D] px-6 py-5 text-[#FAF9F6]">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-6 w-6 text-[#86EFAC]" />
                  <div>
                    <h3 className="font-editorial text-2xl font-normal">
                      {proposal.status === "paid"
                        ? "Agreement Signed & Deposit Paid"
                        : "Agreement Cryptographically Signed"}
                    </h3>
                    <p className="text-xs text-[#C7DDD1]">
                      Accepted by {proposal.receipt.signerName} (
                      {proposal.receipt.signerEmail}) on{" "}
                      {new Date(proposal.receipt.acceptedAt).toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/p/${proposal.slug}/receipt`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                >
                  <FileCheck2 className="h-4 w-4" />
                  Printable Audit Receipt
                </Link>
              </div>

              <div className="space-y-6 p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-4">
                    <p className="font-mono text-[10px] tracking-wider text-[#57534E] uppercase">
                      Captured Signature
                    </p>
                    <div className="mt-2 flex min-h-16 items-center">
                      {proposal.receipt.signatureType === "drawn" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={proposal.receipt.signatureData}
                          alt={`Signature of ${proposal.receipt.signerName}`}
                          className="max-h-16 object-contain"
                        />
                      ) : (
                        <span className="font-editorial text-3xl italic text-[#141413]">
                          {proposal.receipt.signatureData}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#57534E]">
                      {proposal.receipt.signerName}
                      {proposal.receipt.signerTitle
                        ? ` · ${proposal.receipt.signerTitle}`
                        : ""}
                      {proposal.receipt.signerCompany
                        ? `, ${proposal.receipt.signerCompany}`
                        : ""}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-4">
                    <p className="font-mono text-[10px] tracking-wider text-[#57534E] uppercase">
                      Tamper-Evident SHA-256 Receipt Seal
                    </p>
                    <p className="mt-2 break-all font-mono text-xs leading-relaxed text-[#14532D]">
                      {proposal.receipt.receiptHash}
                    </p>
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-[#57534E]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#14532D]" />
                      Scope &amp; totals permanently locked against post-sign edits.
                    </p>
                  </div>
                </div>

                {/* Deposit Payment CTA or Paid Confirmation */}
                {proposal.status === "paid" && proposal.receipt.paidAt ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14532D] text-white">
                        <Check className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#14532D]">
                          Deposit Paid:{" "}
                          {formatCentsExact(
                            proposal.receipt.paidAmountCents ??
                              proposal.receipt.depositCents,
                            proposal.currency
                          )}
                        </p>
                        <p className="font-mono text-xs text-[#166534]">
                          Ref: {proposal.receipt.paymentReference} · Provider:{" "}
                          {proposal.receipt.paymentProvider}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/p/${proposal.slug}/receipt`}
                      className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                    >
                      Download / Print Receipt
                    </Link>
                  </div>
                ) : (
                  proposal.receipt.depositCents > 0 && (
                    <div className="rounded-xl border border-[#DDD6CA] bg-[#FAF9F6] p-5">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div>
                          <p className="font-mono text-[10px] tracking-wider text-[#B45309] uppercase">
                            FINAL STEP · DEPOSIT CHECKOUT
                          </p>
                          <h4 className="mt-1 text-base font-semibold text-[#141413]">
                            Complete{" "}
                            {formatCentsExact(
                              proposal.receipt.depositCents,
                              proposal.currency
                            )}{" "}
                            acceptance deposit
                          </h4>
                          <p className="mt-0.5 text-xs text-[#57534E]">
                            {stripeMode === "live"
                              ? "Secure Stripe Checkout for the exact locked deposit amount."
                              : "Stripe Test-Mode Simulator active locally (set STRIPE_SECRET_KEY for live Stripe Checkout)."}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleStartDepositCheckout}
                          disabled={checkoutLoading}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#14532D] px-5 py-3 text-sm font-semibold text-[#FAF9F6] shadow-xs transition hover:bg-[#0F3F22] disabled:opacity-60"
                        >
                          <CreditCard className="h-4 w-4" />
                          {checkoutLoading
                            ? "Opening Checkout…"
                            : `Pay ${formatCents(
                                proposal.receipt.depositCents,
                                proposal.currency
                              )} Deposit`}
                        </button>
                      </div>
                      {checkoutError && (
                        <p className="mt-3 text-xs font-medium text-red-700">
                          {checkoutError}
                        </p>
                      )}
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            /* Unsigned E-Signature Acceptance Form */
            <form
              onSubmit={handleAcceptSubmit}
              className="overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white shadow-xs"
            >
              <div className="border-b border-[#E5E0D8] bg-[#F2EFE9]/70 px-6 py-5">
                <p className="font-mono text-xs font-medium tracking-[0.16em] text-[#14532D] uppercase">
                  E-SIGNATURE &amp; ACCEPTANCE
                </p>
                <h2 className="mt-1.5 font-editorial text-3xl font-normal text-[#141413]">
                  Approve scope &amp; execute agreement
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Signing seals your selected scope (
                  <span className="font-mono font-semibold text-[#141413]">
                    {formatCentsExact(liveSummary.totalCents, proposal.currency)}
                  </span>
                  ) into a SHA-256 tamper-evident receipt and unlocks instant{" "}
                  {proposal.depositPercent}% deposit checkout (
                  <span className="font-mono font-semibold text-[#14532D]">
                    {formatCentsExact(liveSummary.depositCents, proposal.currency)}
                  </span>
                  ).
                </p>
              </div>

              <div className="space-y-6 p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#141413]">
                      Full Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      placeholder="Elena Vance"
                      className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] focus:border-[#14532D] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141413]">
                      Work Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={signerEmail}
                      onChange={(e) => setSignerEmail(e.target.value)}
                      placeholder="elena@kestrellabs.io"
                      className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] focus:border-[#14532D] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141413]">
                      Title / Role
                    </label>
                    <input
                      type="text"
                      value={signerTitle}
                      onChange={(e) => setSignerTitle(e.target.value)}
                      placeholder="VP of Marketing"
                      className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] focus:border-[#14532D] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#141413]">
                      Company
                    </label>
                    <input
                      type="text"
                      value={signerCompany}
                      onChange={(e) => setSignerCompany(e.target.value)}
                      placeholder="Kestrel Labs"
                      className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] focus:border-[#14532D] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#141413]">
                    Signature *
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

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-4">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#C8C0B4] accent-[#14532D]"
                  />
                  <span className="text-xs leading-relaxed text-[#44403C]">
                    I am authorized to execute this agreement on behalf of{" "}
                    <strong>{signerCompany || proposal.clientCompany}</strong>. I
                    accept the selected scope items totaling{" "}
                    <strong className="font-mono">
                      {formatCentsExact(liveSummary.totalCents, proposal.currency)}
                    </strong>{" "}
                    and agree to the engagement terms and{" "}
                    {proposal.depositPercent}% acceptance deposit.
                  </span>
                </label>

                {acceptError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    {acceptError}
                  </div>
                )}

                <div className="flex flex-col justify-between gap-4 border-t border-[#EFECE6] pt-5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2 text-xs text-[#57534E]">
                    <ShieldCheck className="h-4 w-4 text-[#14532D]" />
                    <span>
                      Records canonical SHA-256 hash, timestamp, IP &amp; locked
                      totals
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-[#FAF9F6] shadow-xs transition disabled:opacity-60 ${theme.buttonBg} ${theme.buttonHover}`}
                  >
                    {submitting
                      ? "Sealing Agreement…"
                      : `Accept & Sign (${formatCents(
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

      {/* Subtle Viral Footer Badge (removable in Cloud Pro / ee/) */}
      {showBrandingBadge && (
        <footer className="no-print border-t border-[#E5E0D8] py-8 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E0D8] bg-white px-4 py-1.5 text-xs text-[#57534E] transition hover:border-[#14532D] hover:text-[#141413]"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded bg-[#14532D] font-editorial text-[10px] text-white">
              C
            </span>
            <span>
              Built with <strong className="text-[#141413]">Cosine</strong> ·
              Open-Source Proposals
            </span>
          </Link>
        </footer>
      )}

      {/* Built-in Stripe Test-Mode Deposit Checkout Simulator Modal */}
      {simulatorSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] bg-[#141413] px-6 py-4 text-[#FAF9F6]">
              <div>
                <p className="font-mono text-[10px] tracking-widest text-[#86EFAC] uppercase">
                  STRIPE TEST-MODE SIMULATOR
                </p>
                <h3 className="mt-0.5 text-base font-semibold">
                  Acceptance Deposit Checkout
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close checkout simulator"
                onClick={() => setSimulatorSession(null)}
                className="rounded-lg p-1 text-[#A8A29E] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[#57534E]">
                    {proposal.title} ({proposal.depositPercent}% Deposit)
                  </span>
                  <span className="font-mono text-xl font-bold tabular-nums text-[#141413]">
                    {formatCentsExact(
                      simulatorSession.amountCents,
                      simulatorSession.currency
                    )}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-[#78716C]">
                  Session: {simulatorSession.externalSessionId}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-[#E5E0D8] p-4 text-xs">
                <p className="font-mono text-[10px] tracking-wider text-[#57534E] uppercase">
                  Simulated Test Card
                </p>
                <div className="flex items-center justify-between font-mono text-sm text-[#141413]">
                  <span>4242 •••• •••• 4242</span>
                  <span>12/29 · 424</span>
                </div>
                <p className="text-[11px] text-[#57534E]">
                  Dispatches an idempotent{" "}
                  <code className="rounded bg-[#F2EFE9] px-1 py-0.5">
                    checkout.session.completed
                  </code>{" "}
                  event through the same server ledger as live Stripe webhooks.
                </p>
              </div>

              {checkoutError && (
                <p className="text-xs font-medium text-red-700">{checkoutError}</p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSimulatorSession(null)}
                  className="flex-1 rounded-xl border border-[#D6CFC4] px-4 py-2.5 text-xs font-semibold text-[#57534E] hover:border-[#141413] hover:text-[#141413]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={simulatingPayment}
                  onClick={handleCompleteSimulatedPayment}
                  className="flex-1 rounded-xl bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-[#FAF9F6] transition hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {simulatingPayment
                    ? "Processing…"
                    : `Pay ${formatCents(
                        simulatorSession.amountCents,
                        simulatorSession.currency
                      )} Now`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
