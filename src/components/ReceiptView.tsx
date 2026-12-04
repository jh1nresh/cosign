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
import { CosignLogo } from "./CosignLogo";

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
    <div className="min-h-screen bg-[#161513] py-10 text-[#EFE9DE]">
      <div className="mx-auto max-w-[820px] px-6">
        {/* Top Action Bar */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            href={`/p/${proposal.slug}`}
            className="inline-flex items-center gap-2 text-[13px] font-medium text-[#AAA398] transition-colors duration-150 hover:text-[#EFE9DE]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to proposal
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center rounded-[8px] border border-[#EFE9DE]/[0.12] bg-[#262421] px-4 text-[13px] font-medium text-[#EFE9DE] transition-colors duration-150 hover:bg-[#2F2C28]"
            >
              Agency studio
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#EFE9DE] px-4 text-[13px] font-medium text-[#161513] transition-colors duration-150 hover:bg-[#E4DDD0] active:scale-[0.98]"
            >
              <Printer className="h-4 w-4" strokeWidth={1.5} />
              Print or save PDF
            </button>
          </div>
        </div>

        {/* Tactile Paper Acceptance Certificate */}
        <article className="print-flat overflow-hidden rounded-[16px] border border-[#EFE9DE]/[0.12] bg-[#FDFBF7] text-[#1F1B16] shadow-[0_28px_72px_rgba(0,0,0,0.48)]">
          {/* Header Banner */}
          <div className="border-b border-[#1F1B16]/[0.08] bg-[#F7F4EE] px-8 py-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
                <CosignLogo size={18} tone="light" className="shrink-0" />
                <span>Cosign acceptance certificate · {receipt.id}</span>
              </span>
              {integrityValid ? (
                <span className="inline-flex items-center gap-2 font-mono text-[12px] font-medium text-[#15803D]">
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
                  SHA-256 verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 font-mono text-[12px] font-medium text-[#DC2626]">
                  <ShieldAlert className="h-4 w-4" strokeWidth={1.5} />
                  Hash mismatch
                </span>
              )}
            </div>
            <h1 className="mt-4 font-editorial text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-[#1F1B16]">
              {receipt.proposalTitle}
            </h1>
            <p className="mt-2 text-[14px] text-[#5E554A]">
              Between {proposal.agencyName} and {receipt.signerCompany}
            </p>
            <div className="mt-6 h-px w-full bg-[#C9A66B]/60" />
          </div>

          <div className="space-y-8 p-8">
            {/* Parties & Audit Metadata */}
            <div className="grid gap-6 border-b border-[#1F1B16]/[0.08] pb-6 sm:grid-cols-2">
              <div>
                <p className="text-[12px] text-[#7B7266]">
                  Executed by client
                </p>
                <p className="mt-2 text-[14px] font-medium text-[#1F1B16]">
                  {receipt.signerName}
                </p>
                {receipt.signerTitle && (
                  <p className="text-[13px] text-[#5E554A]">
                    {receipt.signerTitle}
                  </p>
                )}
                <p className="text-[13px] text-[#5E554A]">
                  {receipt.signerCompany}
                </p>
                <p className="mt-1 font-mono text-[12px] text-[#7B7266]">
                  {receipt.signerEmail}
                </p>
              </div>

              <div>
                <p className="text-[12px] text-[#7B7266]">Audit trail</p>
                <dl className="mt-2 space-y-2 text-[13px]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#5E554A]">Accepted UTC</dt>
                    <dd className="font-mono tabular-nums text-[#1F1B16]">
                      {receipt.acceptedAt}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#5E554A]">IP address</dt>
                    <dd className="font-mono tabular-nums text-[#1F1B16]">
                      {receipt.ipAddress}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#5E554A]">Deposit status</dt>
                    <dd className="font-medium text-[#15803D]">
                      {receipt.paidAt ? "Paid" : "Awaiting payment"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Locked Line Items */}
            <div>
              <p className="text-[12px] text-[#7B7266]">
                Locked scope and integer-cent pricing
              </p>
              <table className="mt-3 w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[#1F1B16]/[0.10] text-[12px] font-medium text-[#7B7266]">
                    <th className="py-3 font-medium">Item</th>
                    <th className="py-3 text-right font-medium">Qty</th>
                    <th className="py-3 text-right font-medium">Unit</th>
                    <th className="py-3 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F1B16]/[0.06]">
                  {receipt.selectedItems.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-[#1F1B16]">
                          {item.name}
                        </p>
                        <p className="text-[12px] text-[#7B7266]">
                          {item.billingCycle === "monthly"
                            ? "Monthly recurring"
                            : "One-time"}
                        </p>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#5E554A]">
                        {item.quantity}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-[#5E554A]">
                        {formatCentsExact(item.unitPriceCents, receipt.currency)}
                      </td>
                      <td className="py-3 text-right font-mono font-medium tabular-nums text-[#1F1B16]">
                        {formatCentsExact(item.lineTotalCents, receipt.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-4 ml-auto max-w-xs space-y-2 border-t border-[#1F1B16]/[0.10] pt-4 text-[14px]">
                <div className="flex justify-between text-[#5E554A]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums text-[#1F1B16]">
                    {formatCentsExact(receipt.subtotalCents, receipt.currency)}
                  </span>
                </div>
                {receipt.taxBps > 0 && (
                  <div className="flex justify-between text-[#5E554A]">
                    <span>Tax ({formatTaxBps(receipt.taxBps)})</span>
                    <span className="font-mono tabular-nums text-[#1F1B16]">
                      {formatCentsExact(receipt.taxCents, receipt.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-[15px] font-medium text-[#1F1B16]">
                  <span>Total agreed</span>
                  <span className="font-mono tabular-nums">
                    {formatCentsExact(receipt.totalCents, receipt.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-[13px] text-[#8C6A2E]">
                  <span>Deposit ({receipt.depositPercent}%)</span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatCentsExact(receipt.depositCents, receipt.currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Deposit Payment Verification */}
            {receipt.paidAt && (
              <div className="flex items-start gap-3 rounded-[8px] border border-[#16A34A]/25 bg-[#F7F4EE] px-5 py-4">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]"
                  strokeWidth={1.5}
                />
                <div className="text-[13px]">
                  <p className="font-medium text-[#1F1B16]">
                    Deposit cleared:{" "}
                    <span className="font-mono tabular-nums text-[#15803D]">
                      {formatCentsExact(
                        receipt.paidAmountCents ?? receipt.depositCents,
                        receipt.currency
                      )}
                    </span>
                  </p>
                  <p className="mt-1 font-mono text-[12px] text-[#7B7266]">
                    Paid {receipt.paidAt} · {receipt.paymentProvider} · Ref{" "}
                    {receipt.paymentReference}
                  </p>
                </div>
              </div>
            )}

            {/* Rendered Signature & SHA-256 Digest */}
            <div className="grid gap-6 border-t border-[#1F1B16]/[0.08] pt-6 sm:grid-cols-2">
              <div>
                <p className="text-[12px] text-[#7B7266]">
                  Electronic signature
                </p>
                <div className="mt-3 flex min-h-20 items-center rounded-[8px] border border-[#1F1B16]/[0.08] bg-[#F7F4EE] px-4 py-3">
                  {receipt.signatureType === "drawn" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={receipt.signatureData}
                      alt={`Signature of ${receipt.signerName}`}
                      className="max-h-16 object-contain"
                    />
                  ) : (
                    <span className="font-editorial text-[28px] font-normal tracking-[-0.01em] text-[#1F1B16]">
                      {receipt.signatureData}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <p className="text-[12px] text-[#7B7266]">
                  Cryptographic digest (SHA-256)
                </p>
                <p className="mt-3 break-all rounded-[8px] border border-[#1F1B16]/[0.08] bg-[#F7F4EE] p-3 font-mono text-[12px] leading-relaxed text-[#1F1B16]">
                  {receipt.receiptHash}
                </p>
                <p className="mt-2 font-mono text-[12px] text-[#7B7266]">
                  Signature hash {receipt.signatureSha256.slice(0, 24)}…
                </p>
              </div>
            </div>

            {/* Expandable Canonical Audit Payload */}
            <div className="no-print border-t border-[#1F1B16]/[0.08] pt-4">
              <button
                type="button"
                onClick={() => setShowCanonical((v) => !v)}
                className="inline-flex items-center gap-2 font-mono text-[12px] text-[#5E554A] transition-colors duration-150 hover:text-[#1F1B16]"
              >
                {showCanonical ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
                )}
                {showCanonical
                  ? "Hide canonical signed JSON payload"
                  : "Inspect canonical signed JSON payload"}
              </button>
              {showCanonical && (
                <pre className="mt-3 max-h-64 overflow-auto rounded-[8px] border border-[#1F1B16]/[0.10] bg-[#161513] p-4 font-mono text-[12px] text-[#EFE9DE]">
                  {JSON.stringify(
                    JSON.parse(receipt.canonicalPayload),
                    null,
                    2
                  )}
                </pre>
              )}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
