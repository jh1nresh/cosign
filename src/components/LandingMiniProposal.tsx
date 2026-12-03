"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Lock, Minus, Plus, ShieldCheck } from "lucide-react";
import { calculateProposalTotals, formatCents } from "@/lib/pricing";
import { ItemSelectionInput, PricingItem, SignatureType } from "@/lib/types";
import { SignaturePad } from "./SignaturePad";

const MINI_ITEMS: PricingItem[] = [
  {
    id: "mini_brand",
    name: "Brand System & Web Flagship",
    description: "Core positioning, design system, and 6-page Next.js launch site.",
    unitPriceCents: 1_450_000, // $14,500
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
    name: "60s Product Launch Film",
    description: "Kinetic UI launch reel for hero & social release.",
    unitPriceCents: 380_000, // $3,800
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
    name: "Customer Case Study Modules",
    description: "Editorial write-up & metric cards ($1,200 each).",
    unitPriceCents: 120_000, // $1,200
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
    name: "Design Systems Advisory",
    description: "Weekly post-launch engineering & design office hours.",
    unitPriceCents: 280_000, // $2,800/mo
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

  // Live SHA-256 fingerprint preview of the interactive selection + signature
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
    <div className="overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white shadow-[0_24px_60px_-24px_rgba(20,20,19,0.16)]">
      {/* Proposal Mini-Cover Header */}
      <div className="bg-[#113A28] px-6 py-5 text-[#FAF9F6]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.18em] text-[#A7CEB8] uppercase">
            INTERACTIVE PREVIEW · TRY IT LIVE
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-[#E6F2EC]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#86EFAC]" />
            Integer-Cent Math
          </span>
        </div>
        <h3 className="mt-2 font-editorial text-2xl leading-tight font-normal tracking-tight">
          Kestrel Labs — Brand &amp; Flagship Scope
        </h3>
        <p className="mt-1 text-xs text-[#C7DDD1]">
          Toggle optional scope items below &amp; test the signature pad.
        </p>
      </div>

      {/* Interactive Scope & Pricing */}
      <div className="divide-y divide-[#EFECE6] px-6 py-2">
        {MINI_ITEMS.map((item) => {
          const sel = selections.find((s) => s.itemId === item.id)!;
          const lineTotal = item.unitPriceCents * sel.quantity;

          return (
            <div
              key={item.id}
              className={`flex items-start justify-between gap-3 py-3.5 transition ${
                sel.selected ? "opacity-100" : "opacity-60 hover:opacity-85"
              }`}
            >
              <div className="flex items-start gap-3">
                {item.isOptional ? (
                  <button
                    type="button"
                    aria-label={`Toggle ${item.name}`}
                    onClick={() => toggleItem(item.id)}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                      sel.selected
                        ? "border-[#14532D] bg-[#14532D] text-white"
                        : "border-[#C8C0B4] bg-white hover:border-[#14532D]"
                    }`}
                  >
                    {sel.selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-[#141413]">
                      {item.name}
                    </span>
                    {item.isOptional ? (
                      <span className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[10px] text-[#57534E]">
                        ADD-ON
                      </span>
                    ) : (
                      <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[10px] text-[#14532D]">
                        REQUIRED
                      </span>
                    )}
                    {item.billingCycle === "monthly" && (
                      <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] text-[#92400E]">
                        MONTHLY
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#57534E]">{item.description}</p>

                  {item.allowQuantityChange && (
                    <div className="mt-2 inline-flex items-center gap-2 rounded-md border border-[#E5E0D8] bg-[#FAF9F6] px-1.5 py-0.5">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.name}`}
                        onClick={() =>
                          adjustQty(item.id, -1, item.minQty, item.maxQty)
                        }
                        className="p-0.5 text-[#57534E] hover:text-[#141413]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-6 text-center font-mono text-xs font-medium tabular-nums">
                        {sel.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.name}`}
                        onClick={() =>
                          adjustQty(item.id, 1, item.minQty, item.maxQty)
                        }
                        className="p-0.5 text-[#57534E] hover:text-[#141413]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 text-right font-mono text-sm font-semibold tabular-nums text-[#141413]">
                {formatCents(lineTotal)}
                {item.billingCycle === "monthly" && (
                  <span className="text-[11px] font-normal text-[#78716C]">/mo</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Total + Deposit Bar */}
      <div className="border-y border-[#E5E0D8] bg-[#FAF9F6] px-6 py-4">
        <div className="flex items-baseline justify-between text-xs text-[#57534E]">
          <span>Selected Scope Total</span>
          <span className="font-mono text-base font-semibold tabular-nums text-[#141413]">
            {formatCents(summary.totalCents)}
          </span>
        </div>
        <div className="mt-1.5 flex items-baseline justify-between">
          <span className="text-xs font-medium text-[#14532D]">
            50% Deposit Due on Signing (Stripe)
          </span>
          <span className="font-mono text-lg font-bold tabular-nums text-[#14532D]">
            {formatCents(summary.depositCents)}
          </span>
        </div>
      </div>

      {/* Live Signature Pad Tester */}
      <div className="px-6 py-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[#57534E] uppercase">
            Live E-Signature Pad
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#14532D]">
            <ShieldCheck className="h-3 w-3" />
            SHA-256: {previewHash}…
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

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-[#57534E]">
            {signatureData
              ? "Signature captured! Test the full persistence & Stripe flow:"
              : "Sign above or open the full interactive demo proposal."}
          </p>
          <Link
            href="/p/demo"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FAF9F6] transition hover:bg-[#0F3F22]"
          >
            Full Demo
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
