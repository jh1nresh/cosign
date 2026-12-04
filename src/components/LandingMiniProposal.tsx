"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { calculateProposalTotals, defaultSelectionsForItems, formatCents } from "@/lib/pricing";
import { ItemSelectionInput, PricingItem, SignatureType } from "@/lib/types";
import { ScopeRow } from "./ScopeItems";
import { SignaturePad } from "./SignaturePad";

const MINI_ITEMS: PricingItem[] = [
  { id: "mini_brand", name: "Brand system and web flagship", description: "Positioning, typography tokens, and 6-page Next.js launch site", unitPriceCents: 1_450_000, billingCycle: "one_time", isOptional: false, selectedByDefault: true, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false },
  { id: "mini_motion", name: "60s product launch film", description: "Art-directed launch reel for hero and social release", unitPriceCents: 380_000, billingCycle: "one_time", isOptional: true, selectedByDefault: true, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false },
  { id: "mini_cases", name: "Customer case study modules", description: "Editorial write-up and metric cards, $1,200 each", unitPriceCents: 120_000, billingCycle: "one_time", isOptional: true, selectedByDefault: false, quantity: 2, minQty: 1, maxQty: 5, allowQuantityChange: true },
  { id: "mini_retainer", name: "Design systems advisory", description: "Weekly post-launch engineering and design office hours", unitPriceCents: 280_000, billingCycle: "monthly", isOptional: true, selectedByDefault: false, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false },
];

export function LandingMiniProposal() {
  const [selections, setSelections] = useState<ItemSelectionInput[]>(() => defaultSelectionsForItems(MINI_ITEMS));
  const [signatureType, setSignatureType] = useState<SignatureType>("drawn");
  const [signatureData, setSignatureData] = useState("");
  const [previewHash, setPreviewHash] = useState("e3b0c44298fc1c14");

  const summary = useMemo(() => calculateProposalTotals(MINI_ITEMS, selections, 0, 50, "USD"), [selections]);

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      items: summary.selectedItems.map((i) => [i.id, i.quantity, i.lineTotalCents]),
      totalCents: summary.totalCents,
      depositCents: summary.depositCents,
      signed: signatureData.length > 0 ? signatureData.slice(0, 64) : "unsigned",
    });
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload)).then((buf) => {
        if (!active) return;
        setPreviewHash(Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16));
      });
    }
    return () => { active = false; };
  }, [summary, signatureData]);

  const toggleItem = (itemId: string) =>
    setSelections((prev) => prev.map((s) => (s.itemId === itemId ? { ...s, selected: !s.selected } : s)));

  const adjustQty = (itemId: string, delta: number, minQty: number, maxQty: number) =>
    setSelections((prev) =>
      prev.map((s) => (s.itemId === itemId ? { ...s, selected: true, quantity: Math.max(minQty, Math.min(maxQty, s.quantity + delta)) } : s))
    );

  return (
    <div className="overflow-hidden rounded-[16px] border border-[#EFE9DE]/[0.12] bg-[#FDFBF7] text-[#1F1B16] shadow-[0_28px_72px_rgba(0,0,0,0.52)]">
      <div className="bg-[#F7F4EE] px-6 py-5 sm:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[12px] tracking-[0.01em] text-[#7B7266]">Studio North for Kestrel Labs</p>
            <h2 className="mt-1 font-editorial text-[24px] leading-[1.2] font-normal tracking-[-0.015em] text-[#1F1B16]">
              Brand architecture and web flagship
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-3 font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
            <span>Proposal 01</span>
            <span className="text-[#1F1B16]/20">/</span>
            <span className="tabular-nums text-[#5E554A]">sha256 {previewHash}</span>
          </div>
        </div>
        <div className="mt-4 h-px w-full bg-[#C9A66B]/60" />
      </div>

      <div className="grid lg:grid-cols-12">
        <div className="divide-y divide-[#1F1B16]/[0.08] border-b border-[#1F1B16]/[0.08] lg:col-span-7 lg:border-r lg:border-b-0">
          {MINI_ITEMS.map((item) => (
            <ScopeRow
              key={item.id}
              item={item}
              selection={selections.find((s) => s.itemId === item.id)!}
              compact
              onToggle={toggleItem}
              onAdjustQty={adjustQty}
            />
          ))}
        </div>

        <div className="flex flex-col justify-between gap-6 bg-[#F7F4EE]/70 p-6 sm:p-8 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[13px] text-[#5E554A]">Selected scope</span>
              <span className="whitespace-nowrap font-mono text-[16px] font-medium tabular-nums text-[#1F1B16]">
                {formatCents(summary.totalCents)}
              </span>
            </div>
            <div className="h-px w-full bg-[#1F1B16]/[0.08]" />
            <div className="flex items-baseline justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#1F1B16]">50% deposit on signing</p>
                <p className="text-[12px] text-[#7B7266]">Collected via Stripe Checkout</p>
              </div>
              <span className="whitespace-nowrap font-mono text-[24px] leading-none font-medium tabular-nums text-[#8C6A2E]">
                {formatCents(summary.depositCents)}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#1F1B16]/[0.08] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#5E554A]">Client signature</span>
              <span className="font-mono text-[12px] text-[#7B7266]">{signatureData ? "Ready to seal" : "Interactive"}</span>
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

          <div className="flex items-center justify-between gap-4 border-t border-[#1F1B16]/[0.08] pt-4">
            <span className="min-w-0 text-[12px] leading-4 text-[#7B7266]">
              {signatureData ? "Signature ready for full receipt lock" : "Test live scope, signing, and deposit"}
            </span>
            <Link
              href="/p/demo"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[8px] bg-[#1F1B16] px-4 text-[13px] font-medium text-[#FDFBF7] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#322C24] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/45"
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
