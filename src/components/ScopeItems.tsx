"use client";

import React from "react";
import { Check, Lock, Minus, Plus } from "lucide-react";
import { ItemSelectionInput, PricingItem, SignatureType } from "@/lib/types";
import { formatCents, formatCentsExact } from "@/lib/pricing";

interface ScopeRowProps {
  item: PricingItem;
  selection: ItemSelectionInput;
  currency?: string;
  compact?: boolean;
  onToggle: (itemId: string) => void;
  onAdjustQty: (itemId: string, delta: number, minQty: number, maxQty: number) => void;
}

/** Shared interactive scope row used by LandingMiniProposal and ProposalClientView. */
export function ScopeRow({
  item,
  selection,
  currency = "USD",
  compact = false,
  onToggle,
  onAdjustQty,
}: ScopeRowProps) {
  const lineTotal = item.unitPriceCents * selection.quantity;
  const formatPrice = compact ? formatCents : formatCentsExact;

  return (
    <div
      className={`flex justify-between gap-4 transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        compact ? "items-start px-6 py-4 sm:px-8" : "flex-col px-6 py-5 sm:flex-row sm:items-start"
      } ${selection.selected ? "opacity-100" : `${compact ? "" : "bg-[#F7F4EE]/50 "}opacity-55 hover-fine:hover:opacity-85`}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {item.isOptional ? (
          <button
            type="button"
            aria-label={`${compact ? "Toggle" : "Select optional item"} ${item.name}`}
            onClick={() => onToggle(item.id)}
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/45 ${
              selection.selected
                ? "border-[#1F1B16] bg-[#1F1B16] text-[#FDFBF7]"
                : "border-[#1F1B16]/25 bg-[#FDFBF7] hover-fine:hover:border-[#1F1B16]"
            }`}
          >
            {selection.selected && <Check className="h-4 w-4" strokeWidth={1.5} />}
          </button>
        ) : (
          <div
            title="Included in base scope"
            className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[#1F1B16]/[0.10] bg-[#EFE9DF] text-[#7B7266]"
          >
            <Lock className="h-4 w-4 p-0.5" strokeWidth={1.5} />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`${compact ? "text-[14px] leading-5" : "text-[15px]"} break-words font-medium text-[#1F1B16]`}>
              {item.name}
            </span>
            <span className="shrink-0 text-[12px] leading-4 text-[#7B7266]">
              {item.isOptional ? "Optional" : "Included"}
              {item.billingCycle === "monthly" ? " · Monthly" : ""}
            </span>
          </div>
          {item.description && (
            <p className={`mt-1 break-words text-[#5E554A] ${compact ? "text-[13px] leading-5" : "text-[14px] leading-6"}`}>
              {item.description}
            </p>
          )}

          {item.allowQuantityChange && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {!compact && (
                <span className="text-[12px] tabular-nums text-[#7B7266]">
                  Quantity ({item.minQty}–{item.maxQty})
                </span>
              )}
              <div className="inline-flex h-8 items-center gap-2 rounded-[6px] border border-[#1F1B16]/[0.12] bg-[#F7F4EE] px-2">
                <button
                  type="button"
                  aria-label={`Decrease quantity for ${item.name}`}
                  onClick={() => onAdjustQty(item.id, -1, item.minQty, item.maxQty)}
                  disabled={selection.quantity <= item.minQty}
                  className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#5E554A] transition-[color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94] hover-fine:hover:text-[#1F1B16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/45 disabled:opacity-30"
                >
                  <Minus className="h-4 w-4" strokeWidth={1.5} />
                </button>
                <span className="min-w-6 text-center font-mono text-[13px] font-medium tabular-nums text-[#1F1B16]">
                  {selection.quantity}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity for ${item.name}`}
                  onClick={() => onAdjustQty(item.id, 1, item.minQty, item.maxQty)}
                  disabled={selection.quantity >= item.maxQty}
                  className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[#5E554A] transition-[color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.94] hover-fine:hover:text-[#1F1B16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/45 disabled:opacity-30"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
              {!compact && (
                <span className="font-mono text-[12px] tabular-nums text-[#7B7266]">
                  {formatCentsExact(item.unitPriceCents, currency)} each
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={`shrink-0 whitespace-nowrap text-right font-mono font-medium tabular-nums text-[#1F1B16] ${compact ? "text-[14px] leading-5" : "text-[15px]"}`}>
        {formatPrice(lineTotal, currency)}
        {item.billingCycle === "monthly" && <span className="text-[12px] font-normal text-[#7B7266]">/mo</span>}
      </div>
    </div>
  );
}

/** Shared rendered signature box with explicit image dimensions to eliminate CLS. */
export function SignatureDisplay({
  type,
  data,
  signerName,
}: {
  type: SignatureType;
  data: string;
  signerName: string;
}) {
  return type === "drawn" ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={data} alt={`Signature of ${signerName}`} width={320} height={64} className="h-16 w-auto max-w-full object-contain" />
  ) : (
    <span className="break-words font-editorial text-[26px] leading-tight font-normal tracking-[-0.01em] text-[#1F1B16] sm:text-[28px]">
      {data}
    </span>
  );
}
