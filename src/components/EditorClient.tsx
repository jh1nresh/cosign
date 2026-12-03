"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileCheck2,
  Lock,
  Plus,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import {
  BlockType,
  ContentBlock,
  CoverAccent,
  PricingItem,
  Proposal,
} from "@/lib/types";
import { ACCENT_THEMES, STATUS_STYLES } from "@/lib/accents";
import {
  calculateProposalTotals,
  formatCentsExact,
  formatTaxBps,
} from "@/lib/pricing";
import { AdminAuthGate } from "./AdminAuthGate";

interface EditorClientProps {
  proposalId: string;
}

const ACCENT_KEYS: CoverAccent[] = [
  "veridian",
  "obsidian",
  "terracotta",
  "cobalt",
  "espresso",
];

const BLOCK_TYPES: Array<{ value: BlockType; label: string }> = [
  { value: "summary", label: "Executive Summary" },
  { value: "deliverables", label: "Scope & Deliverables" },
  { value: "timeline", label: "Timeline & Milestones" },
  { value: "testimonial", label: "Case Study / Quote" },
  { value: "terms", label: "Terms & Conditions" },
  { value: "note", label: "Custom Section" },
];

export function EditorClient({ proposalId }: EditorClientProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadProposal = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/proposals/${proposalId}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setAuthorized(false);
        setAuthChecked(true);
        return;
      }
      if (res.status === 404) {
        setNotFound(true);
        setAuthorized(true);
        setAuthChecked(true);
        return;
      }
      const data = await res.json();
      setProposal(data.proposal);
      setAuthorized(true);
      setAuthChecked(true);
    } finally {
      setLoading(false);
    }
  }, [proposalId]);

  useEffect(() => {
    loadProposal();
  }, [loadProposal]);

  const isLocked = Boolean(
    proposal &&
      (proposal.status === "signed" ||
        proposal.status === "paid" ||
        proposal.receipt)
  );

  const livePreviewTotals = useMemo(() => {
    if (!proposal || proposal.pricingItems.length === 0) return null;
    try {
      return calculateProposalTotals(
        proposal.pricingItems,
        undefined,
        proposal.taxBps,
        proposal.depositPercent,
        proposal.currency
      );
    } catch {
      return null;
    }
  }, [proposal]);

  const handleSave = async (nextStatus?: "draft" | "sent") => {
    if (!proposal || isLocked) return;
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const statusToSave =
        nextStatus ??
        (proposal.status === "draft" ||
        proposal.status === "sent" ||
        proposal.status === "viewed"
          ? proposal.status
          : "draft");

      const res = await fetch(`/api/admin/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: proposal.slug,
          title: proposal.title,
          subtitle: proposal.subtitle,
          agencyName: proposal.agencyName,
          agencyEmail: proposal.agencyEmail,
          agencyWebsite: proposal.agencyWebsite,
          clientName: proposal.clientName,
          clientCompany: proposal.clientCompany,
          clientEmail: proposal.clientEmail,
          coverAccent: proposal.coverAccent,
          currency: proposal.currency,
          taxBps: proposal.taxBps,
          depositPercent: proposal.depositPercent,
          validUntil: proposal.validUntil,
          status: statusToSave,
          blocks: proposal.blocks,
          pricingItems: proposal.pricingItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Failed to save proposal.");
        return;
      }
      setProposal(data.proposal);
      setSaveMessage(
        nextStatus === "sent"
          ? "Published & marked Sent! Share link ready."
          : "Changes saved."
      );
      setTimeout(() => setSaveMessage(null), 3000);
    } catch {
      setSaveError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  };

  const copyClientLink = async () => {
    if (!proposal) return;
    const url = `${window.location.origin}/p/${proposal.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  // Block operations
  const addBlock = () => {
    if (!proposal || isLocked) return;
    const nextNum = String(proposal.blocks.length + 1).padStart(2, "0");
    const newBlock: ContentBlock = {
      id: `blk_${Date.now().toString(36)}`,
      type: "deliverables",
      eyebrow: `${nextNum} / NEW SECTION`,
      heading: "Section headline",
      body: "Describe the deliverable, milestone, or narrative point clearly.",
      bullets: [],
    };
    setProposal({ ...proposal, blocks: [...proposal.blocks, newBlock] });
  };

  const updateBlock = (index: number, patch: Partial<ContentBlock>) => {
    if (!proposal || isLocked) return;
    const next = [...proposal.blocks];
    next[index] = { ...next[index], ...patch };
    setProposal({ ...proposal, blocks: next });
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    if (!proposal || isLocked) return;
    const target = index + delta;
    if (target < 0 || target >= proposal.blocks.length) return;
    const next = [...proposal.blocks];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    setProposal({ ...proposal, blocks: next });
  };

  const removeBlock = (index: number) => {
    if (!proposal || isLocked) return;
    setProposal({
      ...proposal,
      blocks: proposal.blocks.filter((_, i) => i !== index),
    });
  };

  // Pricing item operations
  const addPricingItem = () => {
    if (!proposal || isLocked) return;
    const newItem: PricingItem = {
      id: `item_${Date.now().toString(36)}`,
      name: "Optional Scope Add-on",
      description: "Describe what is included in this line item.",
      unitPriceCents: 250_000, // $2,500
      billingCycle: "one_time",
      isOptional: true,
      selectedByDefault: false,
      quantity: 1,
      minQty: 1,
      maxQty: 1,
      allowQuantityChange: false,
    };
    setProposal({
      ...proposal,
      pricingItems: [...proposal.pricingItems, newItem],
    });
  };

  const updatePricingItem = (index: number, patch: Partial<PricingItem>) => {
    if (!proposal || isLocked) return;
    const next = [...proposal.pricingItems];
    const updated = { ...next[index], ...patch };
    // Keep bounds coherent
    if (!updated.isOptional) {
      updated.selectedByDefault = true;
    }
    if (updated.minQty < 1) updated.minQty = 1;
    if (updated.maxQty < updated.minQty) updated.maxQty = updated.minQty;
    if (updated.quantity < updated.minQty) updated.quantity = updated.minQty;
    if (updated.quantity > updated.maxQty) updated.quantity = updated.maxQty;
    next[index] = updated;
    setProposal({ ...proposal, pricingItems: next });
  };

  const removePricingItem = (index: number) => {
    if (!proposal || isLocked || proposal.pricingItems.length <= 1) return;
    setProposal({
      ...proposal,
      pricingItems: proposal.pricingItems.filter((_, i) => i !== index),
    });
  };

  if (authChecked && !authorized) {
    return <AdminAuthGate onAuthenticated={() => loadProposal()} />;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-sm text-[#57534E]">
        Loading proposal editor…
      </div>
    );
  }

  if (notFound || !proposal) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-6 text-center">
        <h1 className="font-editorial text-3xl text-[#141413]">
          Proposal not found
        </h1>
        <Link
          href="/dashboard"
          className="mt-4 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Agency Studio
        </Link>
      </div>
    );
  }

  const statusStyle = STATUS_STYLES[proposal.status];

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-24 text-[#141413]">
      {/* Sticky Studio Editor Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D8] bg-[#FAF9F6]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E0D8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#57534E] hover:border-[#141413] hover:text-[#141413]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Studio
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-[#141413]">
                  {proposal.title}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${statusStyle.badge}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                  {statusStyle.label}
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#78716C]">
                /p/{proposal.slug} · {proposal.viewCount} views
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyClientLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC4] bg-white px-3 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#14532D]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Client Link
                </>
              )}
            </button>
            <Link
              href={`/p/${proposal.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC4] bg-white px-3 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Preview
            </Link>
            {isLocked ? (
              <Link
                href={`/p/${proposal.slug}/receipt`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FAF9F6]"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                View Signed Receipt
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#141413] bg-white px-3.5 py-2 text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving…" : "Save"}
                </button>
                {proposal.status === "draft" && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave("sent")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#0F3F22] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publish &amp; Send
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 pt-8">
        {saveMessage && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-[#14532D]">
            {saveMessage}
          </div>
        )}
        {saveError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {saveError}
          </div>
        )}

        {isLocked && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#14532D]/30 bg-[#ECFDF5] px-6 py-4">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-[#14532D]" />
              <div>
                <p className="text-sm font-semibold text-[#14532D]">
                  Proposal Locked After Client E-Signature
                </p>
                <p className="text-xs text-[#166534]">
                  Signed by {proposal.receipt?.signerName} · SHA-256{" "}
                  <span className="font-mono">
                    {proposal.receipt?.receiptHash.slice(0, 20)}…
                  </span>
                  . Edits are disabled to guarantee receipt integrity.
                </p>
              </div>
            </div>
            <Link
              href={`/p/${proposal.slug}/receipt`}
              className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3F22]"
            >
              Open Printable Receipt
            </Link>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Column: Blocks & Pricing Items */}
          <div className="space-y-8 lg:col-span-8">
            {/* Cover & Metadata Card */}
            <section className="rounded-2xl border border-[#DDD6CA] bg-white p-6">
              <h2 className="font-mono text-xs font-semibold tracking-[0.14em] text-[#14532D] uppercase">
                01 / Cover &amp; Client Details
              </h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold">
                    Proposal Title
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={proposal.title}
                    onChange={(e) =>
                      setProposal({ ...proposal, title: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold">Subtitle</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={proposal.subtitle}
                    onChange={(e) =>
                      setProposal({ ...proposal, subtitle: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    Client Name
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={proposal.clientName}
                    onChange={(e) =>
                      setProposal({ ...proposal, clientName: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    Client Company
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={proposal.clientCompany}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        clientCompany: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    Client Email
                  </label>
                  <input
                    type="email"
                    disabled={isLocked}
                    value={proposal.clientEmail}
                    onChange={(e) =>
                      setProposal({ ...proposal, clientEmail: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    URL Slug (/p/slug)
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={proposal.slug}
                    onChange={(e) =>
                      setProposal({ ...proposal, slug: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2 font-mono text-xs disabled:opacity-60"
                  />
                </div>
              </div>
            </section>

            {/* Modular Content Blocks */}
            <section className="rounded-2xl border border-[#DDD6CA] bg-white p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-mono text-xs font-semibold tracking-[0.14em] text-[#14532D] uppercase">
                    02 / Modular Narrative Blocks
                  </h2>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    Reorder, add, or edit editorial sections shown above the
                    pricing table.
                  </p>
                </div>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={addBlock}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#141413] hover:border-[#141413]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Block
                  </button>
                )}
              </div>

              <div className="mt-5 space-y-4">
                {proposal.blocks.map((block, index) => (
                  <div
                    key={block.id}
                    className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <select
                          disabled={isLocked}
                          value={block.type}
                          onChange={(e) =>
                            updateBlock(index, {
                              type: e.target.value as BlockType,
                            })
                          }
                          className="rounded-md border border-[#D6CFC4] bg-white px-2 py-1 text-xs font-medium"
                        >
                          {BLOCK_TYPES.map((bt) => (
                            <option key={bt.value} value={bt.value}>
                              {bt.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          disabled={isLocked}
                          value={block.eyebrow}
                          onChange={(e) =>
                            updateBlock(index, { eyebrow: e.target.value })
                          }
                          placeholder="01 / SECTION"
                          className="w-44 rounded-md border border-[#D6CFC4] bg-white px-2 py-1 font-mono text-[11px]"
                        />
                      </div>

                      {!isLocked && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveBlock(index, -1)}
                            disabled={index === 0}
                            className="rounded border border-[#E5E0D8] bg-white p-1 text-[#57534E] disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(index, 1)}
                            disabled={index === proposal.blocks.length - 1}
                            className="rounded border border-[#E5E0D8] bg-white p-1 text-[#57534E] disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBlock(index)}
                            className="rounded border border-[#E5E0D8] bg-white p-1 text-[#78716C] hover:text-red-700"
                            title="Delete block"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 space-y-2.5">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={block.heading}
                        onChange={(e) =>
                          updateBlock(index, { heading: e.target.value })
                        }
                        placeholder="Heading"
                        className="w-full rounded-lg border border-[#D6CFC4] bg-white px-3 py-2 text-sm font-semibold"
                      />
                      <textarea
                        rows={3}
                        disabled={isLocked}
                        value={block.body}
                        onChange={(e) =>
                          updateBlock(index, { body: e.target.value })
                        }
                        placeholder="Section copy..."
                        className="w-full rounded-lg border border-[#D6CFC4] bg-white px-3 py-2 text-sm"
                      />
                      <div>
                        <label className="block font-mono text-[10px] text-[#78716C] uppercase">
                          Bullet Points (one per line, optional)
                        </label>
                        <textarea
                          rows={2}
                          disabled={isLocked}
                          value={(block.bullets || []).join("\n")}
                          onChange={(e) =>
                            updateBlock(index, {
                              bullets: e.target.value
                                .split("\n")
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          placeholder="Deliverable 1&#10;Deliverable 2"
                          className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Interactive Pricing Line Items */}
            <section className="rounded-2xl border border-[#DDD6CA] bg-white p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-mono text-xs font-semibold tracking-[0.14em] text-[#14532D] uppercase">
                    03 / Interactive Pricing &amp; Add-Ons
                  </h2>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    Configure required base scope, optional client-toggleable
                    add-ons, and quantity bounds.
                  </p>
                </div>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={addPricingItem}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#141413] hover:border-[#141413]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line Item
                  </button>
                )}
              </div>

              <div className="mt-5 space-y-4">
                {proposal.pricingItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="grid flex-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-7">
                          <label className="block font-mono text-[10px] text-[#78716C] uppercase">
                            Line Item Name
                          </label>
                          <input
                            type="text"
                            disabled={isLocked}
                            value={item.name}
                            onChange={(e) =>
                              updatePricingItem(idx, { name: e.target.value })
                            }
                            className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-white px-3 py-1.5 text-sm font-semibold"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block font-mono text-[10px] text-[#78716C] uppercase">
                            Unit Price ({proposal.currency})
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            disabled={isLocked}
                            value={Math.round(item.unitPriceCents / 100)}
                            onChange={(e) => {
                              const dollars = Math.max(
                                0,
                                Math.round(Number(e.target.value) || 0)
                              );
                              updatePricingItem(idx, {
                                unitPriceCents: dollars * 100,
                              });
                            }}
                            className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-white px-3 py-1.5 font-mono text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-mono text-[10px] text-[#78716C] uppercase">
                            Cadence
                          </label>
                          <select
                            disabled={isLocked}
                            value={item.billingCycle}
                            onChange={(e) =>
                              updatePricingItem(idx, {
                                billingCycle:
                                  e.target.value === "monthly"
                                    ? "monthly"
                                    : "one_time",
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="one_time">One-Time</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </div>
                      </div>

                      {!isLocked && proposal.pricingItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePricingItem(idx)}
                          className="mt-5 rounded border border-[#E5E0D8] bg-white p-1.5 text-[#78716C] hover:text-red-700"
                          title="Delete item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      disabled={isLocked}
                      value={item.description}
                      onChange={(e) =>
                        updatePricingItem(idx, { description: e.target.value })
                      }
                      placeholder="Short scope description..."
                      className="mt-2.5 w-full rounded-lg border border-[#D6CFC4] bg-white px-3 py-1.5 text-xs"
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          disabled={isLocked}
                          checked={item.isOptional}
                          onChange={(e) =>
                            updatePricingItem(idx, {
                              isOptional: e.target.checked,
                            })
                          }
                          className="accent-[#14532D]"
                        />
                        <span>Optional client add-on</span>
                      </label>

                      {item.isOptional && (
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            disabled={isLocked}
                            checked={item.selectedByDefault}
                            onChange={(e) =>
                              updatePricingItem(idx, {
                                selectedByDefault: e.target.checked,
                              })
                            }
                            className="accent-[#14532D]"
                          />
                          <span>Pre-selected</span>
                        </label>
                      )}

                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          disabled={isLocked}
                          checked={item.allowQuantityChange}
                          onChange={(e) =>
                            updatePricingItem(idx, {
                              allowQuantityChange: e.target.checked,
                              maxQty: e.target.checked
                                ? Math.max(item.maxQty, 5)
                                : item.quantity,
                            })
                          }
                          className="accent-[#14532D]"
                        />
                        <span>Adjustable quantity</span>
                      </label>

                      {item.allowQuantityChange && (
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span>Min</span>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            disabled={isLocked}
                            value={item.minQty}
                            onChange={(e) =>
                              updatePricingItem(idx, {
                                minQty: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-12 rounded border border-[#D6CFC4] bg-white px-1.5 py-0.5"
                          />
                          <span>Max</span>
                          <input
                            type="number"
                            min={item.minQty}
                            max={1000}
                            disabled={isLocked}
                            value={item.maxQty}
                            onChange={(e) =>
                              updatePricingItem(idx, {
                                maxQty: Math.max(
                                  item.minQty,
                                  Number(e.target.value) || item.minQty
                                ),
                              })
                            }
                            className="w-14 rounded border border-[#D6CFC4] bg-white px-1.5 py-0.5"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Sidebar: Theme, Billing Terms & Live Totals */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="rounded-2xl border border-[#DDD6CA] bg-white p-6">
              <h3 className="font-mono text-xs font-semibold tracking-[0.14em] text-[#14532D] uppercase">
                Cover Accent &amp; Billing
              </h3>

              <div className="mt-4">
                <label className="block text-xs font-semibold">
                  Cover Palette
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ACCENT_KEYS.map((key) => {
                    const accent = ACCENT_THEMES[key];
                    const active = proposal.coverAccent === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={isLocked}
                        onClick={() =>
                          setProposal({ ...proposal, coverAccent: key })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? "border-[#141413] bg-[#F2EFE9]"
                            : "border-[#E5E0D8] bg-white hover:border-[#A8A29E]"
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: accent.swatchHex }}
                        />
                        {accent.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold">
                    Currency
                  </label>
                  <select
                    disabled={isLocked}
                    value={proposal.currency}
                    onChange={(e) =>
                      setProposal({ ...proposal, currency: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold">
                    Deposit (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={isLocked}
                    value={proposal.depositPercent}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        depositPercent: Math.max(
                          0,
                          Math.min(100, Math.round(Number(e.target.value) || 0))
                        ),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold">
                    Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.25"
                    disabled={isLocked}
                    value={(proposal.taxBps / 100).toString()}
                    onChange={(e) => {
                      const pct = Math.max(
                        0,
                        Math.min(100, Number(e.target.value) || 0)
                      );
                      setProposal({
                        ...proposal,
                        taxBps: Math.round(pct * 100),
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold">
                    Valid Until
                  </label>
                  <input
                    type="date"
                    disabled={isLocked}
                    value={proposal.validUntil || ""}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        validUntil: e.target.value || null,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-2.5 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="mt-5 space-y-3 border-t border-[#EFECE6] pt-4">
                <div>
                  <label className="block text-xs font-semibold">
                    Agency / Studio Name
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={proposal.agencyName}
                    onChange={(e) =>
                      setProposal({ ...proposal, agencyName: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    Agency Website (https://)
                  </label>
                  <input
                    type="url"
                    disabled={isLocked}
                    value={proposal.agencyWebsite}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        agencyWebsite: e.target.value,
                      })
                    }
                    placeholder="https://studionorth.co"
                    className="mt-1 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Live Integer-Cent Ledger Preview */}
            {livePreviewTotals && (
              <div className="rounded-2xl border border-[#14532D]/25 bg-[#113A28] p-6 text-[#FAF9F6]">
                <p className="font-mono text-[10px] tracking-[0.16em] text-[#A7CEB8] uppercase">
                  DEFAULT SELECTION LEDGER
                </p>
                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between text-[#C7DDD1]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums text-white">
                      {formatCentsExact(
                        livePreviewTotals.subtotalCents,
                        proposal.currency
                      )}
                    </span>
                  </div>
                  {livePreviewTotals.taxBps > 0 && (
                    <div className="flex justify-between text-[#C7DDD1]">
                      <span>Tax ({formatTaxBps(livePreviewTotals.taxBps)})</span>
                      <span className="font-mono tabular-nums text-white">
                        {formatCentsExact(
                          livePreviewTotals.taxCents,
                          proposal.currency
                        )}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-white/15 pt-2.5 text-sm font-semibold">
                    <span>Estimated Total</span>
                    <span className="font-mono text-base tabular-nums">
                      {formatCentsExact(
                        livePreviewTotals.totalCents,
                        proposal.currency
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-[#86EFAC]">
                    <span>
                      {proposal.depositPercent}% Deposit on Signing
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums">
                      {formatCentsExact(
                        livePreviewTotals.depositCents,
                        proposal.currency
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
