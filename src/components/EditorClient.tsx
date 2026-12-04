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
  FileText,
  Home,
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
  { value: "summary", label: "Executive summary" },
  { value: "deliverables", label: "Scope and deliverables" },
  { value: "timeline", label: "Timeline and milestones" },
  { value: "testimonial", label: "Case study or quote" },
  { value: "terms", label: "Terms and conditions" },
  { value: "note", label: "Custom section" },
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
        setSaveError(data.error || "Failed to save proposal");
        return;
      }
      setProposal(data.proposal);
      setSaveMessage(
        nextStatus === "sent"
          ? "Published and marked sent"
          : "Changes saved"
      );
      setTimeout(() => setSaveMessage(null), 3000);
    } catch {
      setSaveError("Network error while saving");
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

  const addBlock = () => {
    if (!proposal || isLocked) return;
    const nextNum = String(proposal.blocks.length + 1).padStart(2, "0");
    const newBlock: ContentBlock = {
      id: `blk_${Date.now().toString(36)}`,
      type: "deliverables",
      eyebrow: `${nextNum} · New section`,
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

  const addPricingItem = () => {
    if (!proposal || isLocked) return;
    const newItem: PricingItem = {
      id: `item_${Date.now().toString(36)}`,
      name: "Optional scope add-on",
      description: "Describe what is included in this line item",
      unitPriceCents: 250_000,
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
      <div className="flex min-h-screen items-center justify-center bg-[#141415] text-[14px] text-[#85858B]">
        Loading proposal editor…
      </div>
    );
  }

  if (notFound || !proposal) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#141415] px-6 text-center text-[#EDEDED]">
        <h1 className="text-[24px] font-medium text-[#EDEDED]">
          Proposal not found
        </h1>
        <Link
          href="/dashboard"
          className="mt-4 inline-flex h-10 items-center rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10]"
        >
          Back to agency studio
        </Link>
      </div>
    );
  }

  const statusStyle = STATUS_STYLES[proposal.status];

  return (
    <div className="flex min-h-screen bg-[#141415] text-[#EDEDED]">
      {/* Fixed 248px Graphite Dark Sidebar */}
      <aside className="hidden w-[248px] shrink-0 flex-col justify-between border-r border-[#EDEDED]/[0.08] bg-[#0F0F10] lg:flex">
        <div className="p-4">
          <div className="flex h-10 items-center justify-between px-2">
            <Link href="/" className="inline-flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-[#EDEDED]/15 bg-[#19191B] font-editorial text-[16px] leading-none font-normal text-[#EDEDED]">
                C
              </span>
              <span className="text-[16px] leading-none font-medium tracking-[-0.01em] text-[#EDEDED]">
                Cosign
              </span>
            </Link>
            <span className="font-mono text-[12px] text-[#85858B]">Editor</span>
          </div>

          <div className="mt-6">
            <p className="mb-2 px-2 text-[12px] tracking-[0.01em] text-[#85858B]">
              Workspace
            </p>
            <nav className="space-y-1">
              <Link
                href="/dashboard"
                className="flex h-9 w-full items-center gap-2 rounded-[8px] px-3 text-[14px] text-[#A1A1A6] transition-colors duration-150 hover:bg-[#19191B] hover:text-[#EDEDED]"
              >
                <ArrowLeft className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />
                All proposals
              </Link>
              <div className="relative flex h-9 w-full items-center gap-2 rounded-[8px] bg-[#232325] px-3 text-[14px] font-medium text-[#EDEDED] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r bg-[#C9A66B]" />
                <FileText className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />
                <span className="truncate">{proposal.clientCompany}</span>
              </div>
              <Link
                href={`/p/${proposal.slug}`}
                target="_blank"
                className="flex h-9 w-full items-center gap-2 rounded-[8px] px-3 text-[14px] text-[#A1A1A6] transition-colors duration-150 hover:bg-[#19191B] hover:text-[#EDEDED]"
              >
                <ExternalLink
                  className="h-4 w-4 text-[#85858B]"
                  strokeWidth={1.5}
                />
                Client preview
              </Link>
              <Link
                href="/"
                className="flex h-9 w-full items-center gap-2 rounded-[8px] px-3 text-[14px] text-[#A1A1A6] transition-colors duration-150 hover:bg-[#19191B] hover:text-[#EDEDED]"
              >
                <Home className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />
                Overview
              </Link>
            </nav>
          </div>
        </div>

        <div className="border-t border-[#EDEDED]/[0.08] p-4 text-[12px] text-[#85858B]">
          <p className="px-2 font-mono">/p/{proposal.slug}</p>
          <p className="mt-1 px-2 font-mono tabular-nums">
            {proposal.viewCount} client views
          </p>
        </div>
      </aside>

      {/* Fluid Editor Column */}
      <div className="min-w-0 flex-1 pb-20">
        <header className="sticky top-0 z-20 flex h-16 flex-wrap items-center justify-between gap-3 border-b border-[#EDEDED]/[0.08] bg-[#141415]/90 px-6 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/dashboard"
              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#A1A1A6] hover:text-[#EDEDED] lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <h1 className="truncate text-[16px] font-medium text-[#EDEDED]">
                  {proposal.title}
                </h1>
                <span
                  className={`inline-flex shrink-0 items-center gap-2 text-[12px] ${statusStyle.textDark}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotDark}`}
                  />
                  {statusStyle.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyClientLink}
              className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[13px] font-medium text-[#EDEDED] transition-colors duration-150 hover:bg-[#232325]"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-[#4CC38A]" strokeWidth={1.5} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />
                  Copy link
                </>
              )}
            </button>

            <Link
              href={`/p/${proposal.slug}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[13px] font-medium text-[#EDEDED] transition-colors duration-150 hover:bg-[#232325]"
            >
              <ExternalLink
                className="h-4 w-4 text-[#85858B]"
                strokeWidth={1.5}
              />
              Preview
            </Link>

            {isLocked ? (
              <Link
                href={`/p/${proposal.slug}/receipt`}
                className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10]"
              >
                <FileCheck2 className="h-4 w-4" strokeWidth={1.5} />
                View receipt
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave()}
                  className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.14] bg-[#232325] px-4 text-[13px] font-medium text-[#EDEDED] transition-colors duration-150 hover:bg-[#2C2C2F] disabled:opacity-50"
                >
                  <Save className="h-4 w-4 text-[#A1A1A6]" strokeWidth={1.5} />
                  {saving ? "Saving…" : "Save"}
                </button>
                {proposal.status === "draft" && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave("sent")}
                    className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10] transition-colors duration-150 hover:bg-[#DCDCE0] active:scale-[0.98] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" strokeWidth={1.5} />
                    Publish and send
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] space-y-6 px-6 pt-6 lg:px-8">
          {saveMessage && (
            <div className="rounded-[8px] border border-[#4CC38A]/30 bg-[#4CC38A]/10 px-4 py-3 text-[13px] text-[#4CC38A]">
              {saveMessage}
            </div>
          )}
          {saveError && (
            <div className="rounded-[8px] border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-3 text-[13px] text-[#E5484D]">
              {saveError}
            </div>
          )}

          {isLocked && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#C9A66B]/30 bg-[#19191B] px-6 py-4">
              <div className="flex items-start gap-3">
                <Lock
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A66B]"
                  strokeWidth={1.5}
                />
                <div>
                  <p className="text-[14px] font-medium text-[#EDEDED]">
                    Proposal locked after client e-signature
                  </p>
                  <p className="mt-1 text-[13px] text-[#A1A1A6]">
                    Signed by {proposal.receipt?.signerName} · SHA-256{" "}
                    <span className="font-mono text-[#EDEDED]">
                      {proposal.receipt?.receiptHash.slice(0, 20)}…
                    </span>
                  </p>
                </div>
              </div>
              <Link
                href={`/p/${proposal.slug}/receipt`}
                className="inline-flex h-9 items-center rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10]"
              >
                Open printable receipt
              </Link>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left 8 Columns: Cover, Blocks, Pricing */}
            <div className="space-y-6 lg:col-span-8">
              {/* Cover & Client Details */}
              <section className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
                <h2 className="text-[15px] font-medium text-[#EDEDED]">
                  Cover and client details
                </h2>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] text-[#85858B]">
                      Proposal title
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={proposal.title}
                      onChange={(e) =>
                        setProposal({ ...proposal, title: e.target.value })
                      }
                      className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[14px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[12px] text-[#85858B]">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={proposal.subtitle}
                      onChange={(e) =>
                        setProposal({ ...proposal, subtitle: e.target.value })
                      }
                      className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[14px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Client name
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={proposal.clientName}
                      onChange={(e) =>
                        setProposal({ ...proposal, clientName: e.target.value })
                      }
                      className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[14px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Client company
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
                      className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[14px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Client email
                    </label>
                    <input
                      type="email"
                      disabled={isLocked}
                      value={proposal.clientEmail}
                      onChange={(e) =>
                        setProposal({
                          ...proposal,
                          clientEmail: e.target.value,
                        })
                      }
                      className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[14px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      URL slug (/p/slug)
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={proposal.slug}
                      onChange={(e) =>
                        setProposal({ ...proposal, slug: e.target.value })
                      }
                      className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 font-mono text-[13px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50"
                    />
                  </div>
                </div>
              </section>

              {/* Narrative Blocks */}
              <section className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-[15px] font-medium text-[#EDEDED]">
                      Narrative blocks
                    </h2>
                    <p className="mt-1 text-[13px] text-[#85858B]">
                      Sections rendered above the interactive scope table
                    </p>
                  </div>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={addBlock}
                      className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] px-3 text-[13px] font-medium text-[#EDEDED] transition-colors duration-150 hover:bg-[#2C2C2F]"
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                      Add block
                    </button>
                  )}
                </div>

                <div className="mt-5 space-y-4">
                  {proposal.blocks.map((block, index) => (
                    <div
                      key={block.id}
                      className="rounded-[8px] border border-[#EDEDED]/[0.08] bg-[#141415] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            disabled={isLocked}
                            value={block.type}
                            onChange={(e) =>
                              updateBlock(index, {
                                type: e.target.value as BlockType,
                              })
                            }
                            className="h-8 rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[12px] text-[#EDEDED]"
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
                            placeholder="01 · Section"
                            className="h-8 w-48 rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 font-mono text-[12px] text-[#A1A1A6]"
                          />
                        </div>

                        {!isLocked && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveBlock(index, -1)}
                              disabled={index === 0}
                              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#A1A1A6] hover:text-[#EDEDED] disabled:opacity-30"
                              title="Move up"
                            >
                              <ArrowUp className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBlock(index, 1)}
                              disabled={index === proposal.blocks.length - 1}
                              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#A1A1A6] hover:text-[#EDEDED] disabled:opacity-30"
                              title="Move down"
                            >
                              <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBlock(index)}
                              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#85858B] hover:text-[#E5484D]"
                              title="Delete block"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-3">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={block.heading}
                          onChange={(e) =>
                            updateBlock(index, { heading: e.target.value })
                          }
                          placeholder="Section headline"
                          className="h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[14px] font-medium text-[#EDEDED]"
                        />
                        <textarea
                          rows={3}
                          disabled={isLocked}
                          value={block.body}
                          onChange={(e) =>
                            updateBlock(index, { body: e.target.value })
                          }
                          placeholder="Section copy"
                          className="w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] p-3 text-[14px] text-[#EDEDED]"
                        />
                        <div>
                          <label className="block text-[12px] text-[#85858B]">
                            Deliverable items (one per line)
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
                            className="mt-2 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] p-3 text-[13px] text-[#EDEDED]"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Pricing Line Items */}
              <section className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-[15px] font-medium text-[#EDEDED]">
                      Interactive pricing and add-ons
                    </h2>
                    <p className="mt-1 text-[13px] text-[#85858B]">
                      Required scope, client-selectable add-ons, and quantity
                      bounds
                    </p>
                  </div>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={addPricingItem}
                      className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] px-3 text-[13px] font-medium text-[#EDEDED] transition-colors duration-150 hover:bg-[#2C2C2F]"
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                      Add item
                    </button>
                  )}
                </div>

                <div className="mt-5 space-y-4">
                  {proposal.pricingItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-[8px] border border-[#EDEDED]/[0.08] bg-[#141415] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="grid flex-1 gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-6">
                            <label className="block text-[12px] text-[#85858B]">
                              Line item name
                            </label>
                            <input
                              type="text"
                              disabled={isLocked}
                              value={item.name}
                              onChange={(e) =>
                                updatePricingItem(idx, { name: e.target.value })
                              }
                              className="mt-1 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[14px] font-medium text-[#EDEDED]"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[12px] text-[#85858B]">
                              Unit price ({proposal.currency})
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
                              className="mt-1 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 font-mono text-[14px] tabular-nums text-[#EDEDED]"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[12px] text-[#85858B]">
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
                              className="mt-1 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[13px] text-[#EDEDED]"
                            >
                              <option value="one_time">One-time</option>
                              <option value="monthly">Monthly</option>
                            </select>
                          </div>
                        </div>

                        {!isLocked && proposal.pricingItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePricingItem(idx)}
                            className="mt-5 flex h-9 w-9 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#85858B] hover:text-[#E5484D]"
                            title="Delete item"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        disabled={isLocked}
                        value={item.description}
                        onChange={(e) =>
                          updatePricingItem(idx, {
                            description: e.target.value,
                          })
                        }
                        placeholder="Short scope description"
                        className="mt-3 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[13px] text-[#A1A1A6]"
                      />

                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#A1A1A6]">
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={isLocked}
                            checked={item.isOptional}
                            onChange={(e) =>
                              updatePricingItem(idx, {
                                isOptional: e.target.checked,
                              })
                            }
                            className="accent-[#C9A66B]"
                          />
                          <span>Optional add-on</span>
                        </label>

                        {item.isOptional && (
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              disabled={isLocked}
                              checked={item.selectedByDefault}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  selectedByDefault: e.target.checked,
                                })
                              }
                              className="accent-[#C9A66B]"
                            />
                            <span>Pre-selected</span>
                          </label>
                        )}

                        <label className="inline-flex items-center gap-2">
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
                            className="accent-[#C9A66B]"
                          />
                          <span>Adjustable quantity</span>
                        </label>

                        {item.allowQuantityChange && (
                          <div className="flex items-center gap-2 font-mono text-[12px]">
                            <span>Min</span>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              disabled={isLocked}
                              value={item.minQty}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  minQty: Math.max(
                                    1,
                                    Number(e.target.value) || 1
                                  ),
                                })
                              }
                              className="h-7 w-14 rounded-[4px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[#EDEDED]"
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
                              className="h-7 w-14 rounded-[4px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[#EDEDED]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right 4 Columns: Accent, Billing & Live Ledger */}
            <aside className="space-y-6 lg:col-span-4">
              <div className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
                <h3 className="text-[15px] font-medium text-[#EDEDED]">
                  Monograph rule and billing
                </h3>

                <div className="mt-4">
                  <label className="block text-[12px] text-[#85858B]">
                    Accent rule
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
                          className={`inline-flex h-8 items-center gap-2 rounded-[6px] border px-3 text-[12px] font-medium transition-colors duration-150 ${
                            active
                              ? "border-[#C9A66B] bg-[#232325] text-[#EDEDED]"
                              : "border-[#EDEDED]/[0.08] bg-[#141415] text-[#A1A1A6] hover:text-[#EDEDED]"
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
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
                    <label className="block text-[12px] text-[#85858B]">
                      Currency
                    </label>
                    <select
                      disabled={isLocked}
                      value={proposal.currency}
                      onChange={(e) =>
                        setProposal({ ...proposal, currency: e.target.value })
                      }
                      className="mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-2 text-[13px] text-[#EDEDED]"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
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
                            Math.min(
                              100,
                              Math.round(Number(e.target.value) || 0)
                            )
                          ),
                        })
                      }
                      className="mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 font-mono text-[13px] tabular-nums text-[#EDEDED]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Tax rate (%)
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
                      className="mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 font-mono text-[13px] tabular-nums text-[#EDEDED]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Valid until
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
                      className="mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-2 font-mono text-[12px] text-[#EDEDED]"
                    />
                  </div>
                </div>

                <div className="mt-5 space-y-3 border-t border-[#EDEDED]/[0.08] pt-5">
                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Studio name
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={proposal.agencyName}
                      onChange={(e) =>
                        setProposal({ ...proposal, agencyName: e.target.value })
                      }
                      className="mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[13px] text-[#EDEDED]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[#85858B]">
                      Studio website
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
                      className="mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[13px] text-[#EDEDED]"
                    />
                  </div>
                </div>
              </div>

              {/* Default Selection Ledger */}
              {livePreviewTotals && (
                <div className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
                  <p className="text-[12px] text-[#85858B]">
                    Default selection ledger
                  </p>
                  <div className="mt-4 space-y-3 text-[13px]">
                    <div className="flex justify-between text-[#A1A1A6]">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums text-[#EDEDED]">
                        {formatCentsExact(
                          livePreviewTotals.subtotalCents,
                          proposal.currency
                        )}
                      </span>
                    </div>
                    {livePreviewTotals.taxBps > 0 && (
                      <div className="flex justify-between text-[#A1A1A6]">
                        <span>
                          Tax ({formatTaxBps(livePreviewTotals.taxBps)})
                        </span>
                        <span className="font-mono tabular-nums text-[#EDEDED]">
                          {formatCentsExact(
                            livePreviewTotals.taxCents,
                            proposal.currency
                          )}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[#EDEDED]/[0.08] pt-3 text-[14px] font-medium text-[#EDEDED]">
                      <span>Estimated total</span>
                      <span className="font-mono tabular-nums">
                        {formatCentsExact(
                          livePreviewTotals.totalCents,
                          proposal.currency
                        )}
                      </span>
                    </div>
                    <div className="h-px w-full bg-[#C9A66B]/40" />
                    <div className="flex items-baseline justify-between pt-1">
                      <span className="text-[#A1A1A6]">
                        {proposal.depositPercent}% deposit on signing
                      </span>
                      <span className="font-mono text-[18px] font-medium tabular-nums text-[#C9A66B]">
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
    </div>
  );
}
