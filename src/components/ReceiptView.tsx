"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Printer,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AcceptanceReceipt, Proposal } from "@/lib/types";
import { formatCentsExact, formatTaxBps } from "@/lib/pricing";

interface ReceiptViewProps {
  proposal: Proposal;
  receipt: AcceptanceReceipt;
  integrityValid: boolean;
}

export function ReceiptView({
  proposal,
  receipt,
  integrityValid,
}: ReceiptViewProps) {
  const [showCanonical, setShowCanonical] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF9F6] py-10 text-[#141413]">
      <div className="mx-auto max-w-3xl px-6">
        {/* Top Action Bar */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/p/${proposal.slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57534E] hover:text-[#141413]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Proposal
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard"
              className="rounded-lg border border-[#D6CFC4] bg-white px-3.5 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
            >
              Agency Studio
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#0F3F22]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>

        {/* Certificate Sheet */}
        <article className="print-flat overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white shadow-sm">
          {/* Header Banner */}
          <div className="border-b border-[#E5E0D8] bg-[#141413] px-8 py-7 text-[#FAF9F6]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[11px] tracking-[0.18em] text-[#A7CEB8] uppercase">
                COSINE ACCEPTANCE CERTIFICATE · {receipt.id}
              </span>
              {integrityValid ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14532D] px-3 py-1 font-mono text-[11px] text-[#86EFAC]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  SHA-256 VERIFIED
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-900 px-3 py-1 font-mono text-[11px] text-red-200">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  HASH MISMATCH
                </span>
              )}
            </div>
            <h1 className="mt-4 font-editorial text-3xl font-normal tracking-tight">
              {receipt.proposalTitle}
            </h1>
            <p className="mt-1 text-sm text-[#B8B4AC]">
              Between {proposal.agencyName} and {receipt.signerCompany}
            </p>
          </div>

          <div className="space-y-8 p-8">
            {/* Parties & Audit Metadata */}
            <div className="grid gap-6 border-b border-[#EFECE6] pb-6 sm:grid-cols-2">
              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#78716C] uppercase">
                  Executed By (Client)
                </p>
                <p className="mt-1.5 text-sm font-semibold">{receipt.signerName}</p>
                {receipt.signerTitle && (
                  <p className="text-xs text-[#57534E]">{receipt.signerTitle}</p>
                )}
                <p className="text-xs text-[#57534E]">{receipt.signerCompany}</p>
                <p className="font-mono text-xs text-[#57534E]">
                  {receipt.signerEmail}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#78716C] uppercase">
                  Audit Trail
                </p>
                <dl className="mt-1.5 space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#57534E]">Accepted (UTC):</dt>
                    <dd className="font-mono text-[#141413]">{receipt.acceptedAt}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#57534E]">IP Address:</dt>
                    <dd className="font-mono text-[#141413]">{receipt.ipAddress}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#57534E]">Deposit Status:</dt>
                    <dd className="font-mono font-semibold text-[#14532D]">
                      {receipt.paidAt ? "PAID" : "AWAITING PAYMENT"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Locked Line Items */}
            <div>
              <p className="font-mono text-[10px] tracking-wider text-[#78716C] uppercase">
                Locked Scope &amp; Integer-Cent Pricing
              </p>
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E0D8] font-mono text-[11px] text-[#57534E] uppercase">
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EFE9]">
                  {receipt.selectedItems.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-[#141413]">{item.name}</p>
                        <p className="text-xs text-[#78716C]">
                          {item.billingCycle === "monthly" ? "Monthly recurring" : "One-time"}
                        </p>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#57534E]">
                        {formatCentsExact(item.unitPriceCents, receipt.currency)}
                      </td>
                      <td className="py-3 text-right font-mono font-semibold tabular-nums">
                        {formatCentsExact(item.lineTotalCents, receipt.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-4 ml-auto max-w-xs space-y-1.5 border-t border-[#E5E0D8] pt-4 text-sm">
                <div className="flex justify-between text-[#57534E]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums text-[#141413]">
                    {formatCentsExact(receipt.subtotalCents, receipt.currency)}
                  </span>
                </div>
                {receipt.taxBps > 0 && (
                  <div className="flex justify-between text-[#57534E]">
                    <span>Tax ({formatTaxBps(receipt.taxBps)})</span>
                    <span className="font-mono tabular-nums text-[#141413]">
                      {formatCentsExact(receipt.taxCents, receipt.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-base font-bold">
                  <span>Total Agreed</span>
                  <span className="font-mono tabular-nums">
                    {formatCentsExact(receipt.totalCents, receipt.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#14532D]">
                  <span>Deposit ({receipt.depositPercent}%)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatCentsExact(receipt.depositCents, receipt.currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Deposit Payment Verification */}
            {receipt.paidAt && (
              <div className="flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-5 py-4">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#14532D]" />
                <div className="text-xs">
                  <p className="font-semibold text-[#14532D]">
                    Deposit Cleared:{" "}
                    {formatCentsExact(
                      receipt.paidAmountCents ?? receipt.depositCents,
                      receipt.currency
                    )}
                  </p>
                  <p className="mt-0.5 font-mono text-[#166534]">
                    Paid at {receipt.paidAt} · Provider: {receipt.paymentProvider} ·
                    Ref: {receipt.paymentReference}
                  </p>
                </div>
              </div>
            )}

            {/* Rendered Signature */}
            <div className="grid gap-6 border-t border-[#EFECE6] pt-6 sm:grid-cols-2">
              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#78716C] uppercase">
                  Electronic Signature
                </p>
                <div className="mt-3 flex min-h-20 items-center rounded-lg border border-[#E5E0D8] bg-[#FAF9F6] px-4 py-3">
                  {receipt.signatureType === "drawn" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={receipt.signatureData}
                      alt={`Signature of ${receipt.signerName}`}
                      className="max-h-16 object-contain"
                    />
                  ) : (
                    <span className="font-editorial text-3xl italic text-[#141413]">
                      {receipt.signatureData}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#78716C] uppercase">
                  Cryptographic Digest (SHA-256)
                </p>
                <p className="mt-3 break-all rounded-lg border border-[#E5E0D8] bg-[#FAF9F6] p-3 font-mono text-[11px] leading-relaxed text-[#14532D]">
                  {receipt.receiptHash}
                </p>
                <p className="mt-1.5 font-mono text-[10px] text-[#78716C]">
                  Signature SHA-256: {receipt.signatureSha256.slice(0, 24)}…
                </p>
              </div>
            </div>

            {/* Expandable Canonical Audit Payload */}
            <div className="no-print border-t border-[#EFECE6] pt-4">
              <button
                type="button"
                onClick={() => setShowCanonical((v) => !v)}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#57534E] hover:text-[#141413]"
              >
                {showCanonical ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {showCanonical
                  ? "Hide canonical signed JSON payload"
                  : "Inspect canonical signed JSON payload"}
              </button>
              {showCanonical && (
                <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-[#E5E0D8] bg-[#141413] p-4 font-mono text-[11px] text-[#E7E5E4]">
                  {JSON.stringify(JSON.parse(receipt.canonicalPayload), null, 2)}
                </pre>
              )}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
