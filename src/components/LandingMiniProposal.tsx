"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Lock, Minus, Plus } from "lucide-react";
import { calculateProposalTotals, formatCents } from "@/lib/pricing";
import { ItemSelectionInput, PricingItem, SignatureType } from "@/lib/types";
import { SignaturePad } from "./SignaturePad";

const MINI_ITEMS: PricingItem[] = [
  {
    id: "mini_brand",
    name: "Brand system and web flagship",
    description: "Positioning, typography tokens, and 6-page Next.js launch site",
    unitPriceCents: 1_450_000,
    billingCycle: "one_time",
    isOptional: false,
    selectedByDefault: true,
    quantity: 1,
    minQty: 1,
    maxQty: 1,
    allowQuantityChange: false,
  },
  {
    id: "mini_motion",
    name: "60s product launch film",
    description: "Art-directed launch reel for hero and social release",
    unitPriceCents: 380_000,
    billingCycle: "one_time",
    isOptional: true,
    selectedByDefault: true,
    quantity: 1,
    minQty: 1,
    maxQty: 1,
    allowQuantityChange: false,
  },
  {
    id: "mini_cases",
    name: "Customer case study modules",
    description: "Editorial write-up and metric cards, $1,200 each",
    unitPriceCents: 120_000,
    billingCycle: "one_time",
    isOptional: true,
    selectedByDefault: false,
    quantity: 2,
    minQty: 1,
    maxQty: 5,
    allowQuantityChange: true,
  },
  {
    id: "mini_retainer",
    name: "Design systems advisory",
    description: "Weekly post-launch engineering and design office hours",
    unitPriceCents: 280_000,
    billingCycle: "monthly",
    isOptional: true,
    selectedByDefault: false,
    quantity: 1,
    minQty: 1,
    maxQty: 1,
    allowQuantityChange: false,
  },
];

export function LandingMiniProposal() {
  const [selections, setSelections] = useState<ItemSelectionInput[]>(() =>
    MINI_ITEMS.map((item) => ({
      itemId: item.id,
      selected: !item.isOptional || item.selectedByDefault,
      quantity: item.quantity,
    }))
  );
  const [signatureType, setSignatureType] = useState<SignatureType>("drawn");
  const [signatureData, setSignatureData] = useState("");
  const [previewHash, setPreviewHash] = useState("e3b0c44298fc1c14");

  const summary = useMemo(
    () => calculateProposalTotals(MINI_ITEMS, selections, 0, 50, "USD"),
    [selections]
  );

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      items: summary.selectedItems.map((i) => [i.id, i.quantity, i.lineTotalCents]),
      totalCents: summary.totalCents,
      depositCents: summary.depositCents,
      signed: signatureData.length > 0 ? signatureData.slice(0, 64) : "unsigned",
    });

    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(payload);
      window.crypto.subtle.digest("SHA-256", encoded).then((buf) => {
        if (!active) return;
        const hex = Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        setPreviewHash(hex.slice(0, 16));
      });
    }
    return () => {
      active = false;
    };
  }, [summary, signatureData]);

  const toggleItem = (itemId: string) => {
    setSelections((prev) =>
      prev.map((s) => (s.itemId === itemId ? { ...s, selected: !s.selected } : s))
    );
  };

  const adjustQty = (itemId: string, delta: number, minQty: number, maxQty: number) => {
    setSelections((prev) =>
      prev.map((s) => {
        if (s.itemId !== itemId) return s;
        const nextQty = Math.max(minQty, Math.min(maxQty, s.quantity + delta));
        return { ...s, selected: true, quantity: nextQty };
      })
    );
  };

  return (
    <div className="overflow-hidden rounded-[16px] border border-[#EFE9DE]/[0.12] bg-[#FDFBF7] text-[#1F1B16] shadow-[0_28px_72px_rgba(0,0,0,0.52)]">
      {/* Architectural Monograph Header */}
      <div className="bg-[#F7F4EE] px-6 py-5 sm:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-[12px] tracking-[0.01em] text-[#7B7266]">
              Studio North for Kestrel Labs
            </p>
            <h2 className="mt-1 font-editorial text-[24px] leading-[1.2] font-normal tracking-[-0.015em] text-[#1F1B16]">
              Brand architecture and web flagship
            </h2>
          </div>

          <div className="flex items-center gap-3 font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
            <span>Proposal 01</span>
            <span className="text-[#1F1B16]/20">/</span>
            <span className="text-[#5E554A]">sha256 {previewHash}</span>
          </div>
        </div>
        {/* Signature architectural baseline rule */}
        <div className="mt-4 h-px w-full bg-[#C9A66B]/60" />
      </div>

      {/* Two-column tactile monograph body */}
      <div className="grid lg:grid-cols-12">
        {/* Left: Selectable Scope Items */}
        <div className="divide-y divide-[#1F1B16]/[0.08] border-b border-[#1F1B16]/[0.08] lg:col-span-7 lg:border-r lg:border-b-0">
          {MINI_ITEMS.map((item) => {
            const sel = selections.find((s) => s.itemId === item.id)!;
            const lineTotal = item.unitPriceCents * sel.quantity;

            return (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-4 px-6 py-4 transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-8 ${
                  sel.selected ? "opacity-100" : "opacity-55 hover:opacity-85"
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.isOptional ? (
                    <button
                      type="button"
                      aria-label={`Toggle ${item.name}`}
                      onClick={() => toggleItem(item.id)}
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
                      title="Included in base scope"
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[#1F1B16]/[0.10] bg-[#EFE9DF] text-[#7B7266]"
                    >
                      <Lock className="h-4 w-4 p-0.5" strokeWidth={1.5} />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-[14px] leading-5 font-medium text-[#1F1B16]">
                        {item.name}
                      </span>
                      <span className="text-[12px] leading-4 text-[#7B7266]">
                        {item.isOptional ? "Optional" : "Included"}
                        {item.billingCycle === "monthly" ? " · Monthly" : ""}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] leading-5 text-[#5E554A]">
                      {item.description}
                    </p>

                    {item.allowQuantityChange && (
                      <div className="mt-3 inline-flex h-8 items-center gap-2 rounded-[6px] border border-[#1F1B16]/[0.12] bg-[#F7F4EE] px-2">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.name}`}
                          onClick={() =>
                            adjustQty(item.id, -1, item.minQty, item.maxQty)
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
                            adjustQty(item.id, 1, item.minQty, item.maxQty)
                          }
                          disabled={sel.quantity >= item.maxQty}
                          className="flex h-6 w-6 items-center justify-center text-[#5E554A] transition-colors duration-150 hover:text-[#1F1B16] disabled:opacity-30"
                        >
                          <Plus className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono text-[14px] leading-5 font-medium tabular-nums text-[#1F1B16]">
                  {formatCents(lineTotal)}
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

        {/* Right: Ledger Summary & Live E-Signature */}
        <div className="flex flex-col justify-between gap-6 bg-[#F7F4EE]/70 p-6 sm:p-8 lg:col-span-5">
          {/* Totals */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[13px] text-[#5E554A]">Selected scope</span>
              <span className="font-mono text-[16px] font-medium tabular-nums text-[#1F1B16]">
                {formatCents(summary.totalCents)}
              </span>
            </div>
            <div className="h-px w-full bg-[#1F1B16]/[0.08]" />
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-[#1F1B16]">
                  50% deposit on signing
                </p>
                <p className="text-[12px] text-[#7B7266]">
                  Collected via Stripe Checkout
                </p>
              </div>
              <span className="font-mono text-[24px] leading-none font-medium tabular-nums text-[#8C6A2E]">
                {formatCents(summary.depositCents)}
              </span>
            </div>
          </div>

          {/* Signature Pad */}
          <div className="space-y-2 border-t border-[#1F1B16]/[0.08] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#5E554A]">
                Client signature
              </span>
              <span className="font-mono text-[12px] text-[#7B7266]">
                {signatureData ? "Ready to seal" : "Interactive"}
              </span>
            </div>

            <SignaturePad
              signatureType={signatureType}
              onSignatureTypeChange={setSignatureType}
              signatureData={signatureData}
              onSignatureDataChange={setSignatureData}
              defaultTypedName="Elena Vance"
              compact
            />
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between gap-4 border-t border-[#1F1B16]/[0.08] pt-4">
            <span className="text-[12px] leading-4 text-[#7B7266]">
              {signatureData
                ? "Signature ready for full receipt lock"
                : "Test live scope, signing, and deposit"}
            </span>
            <Link
              href="/p/demo"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[8px] bg-[#1F1B16] px-4 text-[13px] font-medium text-[#FDFBF7] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#322C24] active:scale-[0.98]"
            >
              Full proposal
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
