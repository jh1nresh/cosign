"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Copy, ExternalLink, FileCheck2, FileText, Home, Lock, Plus, Save, Send, Trash2 } from "lucide-react";
import { BlockType, ContentBlock, CoverAccent, PricingItem, Proposal } from "@/lib/types";
import { ACCENT_THEMES, STATUS_STYLES } from "@/lib/accents";
import { calculateProposalTotals, formatCentsExact, formatTaxBps } from "@/lib/pricing";
import { AdminAuthGate } from "./AdminAuthGate";
import { STUDIO_INPUT, STUDIO_INPUT_SM, STUDIO_NAV_LINK, StudioShell } from "./StudioShell";

const ACCENT_KEYS: CoverAccent[] = ["veridian", "obsidian", "terracotta", "cobalt", "espresso"];
const BLOCK_TYPES: Array<{ value: BlockType; label: string }> = [
  { value: "summary", label: "Executive summary" },
  { value: "deliverables", label: "Scope and deliverables" },
  { value: "timeline", label: "Timeline and milestones" },
  { value: "testimonial", label: "Case study or quote" },
  { value: "terms", label: "Terms and conditions" },
  { value: "note", label: "Custom section" },
];
const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/60";
const BLOCK_FIELD = "w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[16px] text-[#EDEDED] focus:border-[#C9A66B] focus:outline-none disabled:opacity-50 sm:text-[14px]";

export function EditorClient({ proposalId }: { proposalId: string }) {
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
      const res = await fetch(`/api/admin/proposals/${proposalId}`, { cache: "no-store" });
      if (res.status === 401) { setAuthorized(false); setAuthChecked(true); return; }
      if (res.status === 404) { setNotFound(true); setAuthorized(true); setAuthChecked(true); return; }
      const data = await res.json();
      setProposal(data.proposal);
      setAuthorized(true);
      setAuthChecked(true);
    } finally {
      setLoading(false);
    }
  }, [proposalId]);

  useEffect(() => { loadProposal(); }, [loadProposal]);

  const isLocked = Boolean(proposal && (proposal.status === "signed" || proposal.status === "paid" || proposal.receipt));

  const livePreviewTotals = useMemo(() => {
    if (!proposal || proposal.pricingItems.length === 0) return null;
    try {
      return calculateProposalTotals(proposal.pricingItems, undefined, proposal.taxBps, proposal.depositPercent, proposal.currency);
    } catch {
      return null;
    }
  }, [proposal]);

  const patchProposal = (patch: Partial<Proposal>) => setProposal((p) => (p ? { ...p, ...patch } : p));

  const handleSave = async (nextStatus?: "draft" | "sent") => {
    if (!proposal || isLocked) return;
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const status = nextStatus ?? (proposal.status === "draft" || proposal.status === "sent" || proposal.status === "viewed" ? proposal.status : "draft");
      const res = await fetch(`/api/admin/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: proposal.slug, title: proposal.title, subtitle: proposal.subtitle,
          agencyName: proposal.agencyName, agencyEmail: proposal.agencyEmail, agencyWebsite: proposal.agencyWebsite,
          clientName: proposal.clientName, clientCompany: proposal.clientCompany, clientEmail: proposal.clientEmail,
          coverAccent: proposal.coverAccent, currency: proposal.currency, taxBps: proposal.taxBps,
          depositPercent: proposal.depositPercent, validUntil: proposal.validUntil, status,
          blocks: proposal.blocks, pricingItems: proposal.pricingItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) return setSaveError(data.error || "Failed to save proposal");
      setProposal(data.proposal);
      setSaveMessage(nextStatus === "sent" ? "Published and marked sent" : "Changes saved");
      setTimeout(() => setSaveMessage(null), 3000);
    } catch {
      setSaveError("Network error while saving");
    } finally {
      setSaving(false);
    }
  };

  const copyClientLink = async () => {
    if (!proposal) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/p/${proposal.slug}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  const addBlock = () => {
    if (!proposal || isLocked) return;
    const num = String(proposal.blocks.length + 1).padStart(2, "0");
    patchProposal({
      blocks: [...proposal.blocks, { id: `blk_${Date.now().toString(36)}`, type: "deliverables", eyebrow: `${num} · New section`, heading: "Section headline", body: "Describe the deliverable, milestone, or narrative point clearly.", bullets: [] }],
    });
  };

  const updateBlock = (index: number, patch: Partial<ContentBlock>) => {
    if (!proposal || isLocked) return;
    patchProposal({ blocks: proposal.blocks.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    if (!proposal || isLocked) return;
    const target = index + delta;
    if (target < 0 || target >= proposal.blocks.length) return;
    const next = [...proposal.blocks];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    patchProposal({ blocks: next });
  };

  const addPricingItem = () => {
    if (!proposal || isLocked) return;
    patchProposal({
      pricingItems: [...proposal.pricingItems, { id: `item_${Date.now().toString(36)}`, name: "Optional scope add-on", description: "Describe what is included in this line item", unitPriceCents: 250_000, billingCycle: "one_time", isOptional: true, selectedByDefault: false, quantity: 1, minQty: 1, maxQty: 1, allowQuantityChange: false }],
    });
  };

  const updatePricingItem = (index: number, patch: Partial<PricingItem>) => {
    if (!proposal || isLocked) return;
    const next = [...proposal.pricingItems];
    const u = { ...next[index], ...patch };
    if (!u.isOptional) u.selectedByDefault = true;
    u.minQty = Math.max(1, u.minQty);
    u.maxQty = Math.max(u.minQty, u.maxQty);
    u.quantity = Math.max(u.minQty, Math.min(u.maxQty, u.quantity));
    next[index] = u;
    patchProposal({ pricingItems: next });
  };

  if (authChecked && !authorized) return <AdminAuthGate onAuthenticated={() => loadProposal()} />;
  if (loading) return <div className="flex min-h-[100dvh] items-center justify-center bg-[#141415] text-[14px] text-[#85858B]">Loading proposal editor…</div>;
  if (notFound || !proposal) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#141415] px-6 text-center text-[#EDEDED]">
        <h1 className="text-[24px] font-medium">Proposal not found</h1>
        <Link href="/dashboard" className="mt-4 inline-flex h-10 items-center rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10]">Back to agency studio</Link>
      </div>
    );
  }

  const statusStyle = STATUS_STYLES[proposal.status];

  const coverFields: Array<{ key: keyof Proposal; label: string; span?: boolean; type?: string; mono?: boolean }> = [
    { key: "title", label: "Proposal title", span: true },
    { key: "subtitle", label: "Subtitle", span: true },
    { key: "clientName", label: "Client name" },
    { key: "clientCompany", label: "Client company" },
    { key: "clientEmail", label: "Client email", type: "email" },
    { key: "slug", label: "URL slug (/p/slug)", mono: true },
  ];

  return (
    <StudioShell
      badge="Editor"
      sidebarBody={
        <div className="mt-6">
          <p className="mb-2 px-2 text-[12px] tracking-[0.01em] text-[#85858B]">Workspace</p>
          <nav className="space-y-1">
            <Link href="/dashboard" className={STUDIO_NAV_LINK}><ArrowLeft className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />All proposals</Link>
            <div className="relative flex h-9 w-full items-center gap-2 rounded-[8px] bg-[#232325] px-3 text-[14px] font-medium text-[#EDEDED] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r bg-[#C9A66B]" />
              <FileText className="h-4 w-4 shrink-0 text-[#85858B]" strokeWidth={1.5} />
              <span className="truncate">{proposal.clientCompany}</span>
            </div>
            <Link href={`/p/${proposal.slug}`} target="_blank" className={STUDIO_NAV_LINK}><ExternalLink className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Client preview</Link>
            <Link href="/" className={STUDIO_NAV_LINK}><Home className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Overview</Link>
          </nav>
        </div>
      }
      sidebarFooter={
        <div className="text-[12px] text-[#85858B]">
          <p className="truncate px-2 font-mono">/p/{proposal.slug}</p>
          <p className="mt-1 px-2 font-mono tabular-nums">{proposal.viewCount} client views</p>
        </div>
      }
    >
      <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#EDEDED]/[0.08] bg-[#141415]/90 px-4 py-2 backdrop-blur-md sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#A1A1A6] hover-fine:hover:text-[#EDEDED] lg:hidden ${FOCUS_RING}`}>
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <h1 className="truncate text-[16px] font-medium text-[#EDEDED]">{proposal.title}</h1>
          <span className={`inline-flex shrink-0 items-center gap-2 text-[12px] ${statusStyle.textDark}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotDark}`} />
            {statusStyle.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={copyClientLink} className={`inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#232325] active:scale-[0.98] ${FOCUS_RING}`}>
            {copiedLink ? <><Check className="h-4 w-4 text-[#4CC38A]" strokeWidth={1.5} />Copied</> : <><Copy className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Copy link</>}
          </button>
          <Link href={`/p/${proposal.slug}`} target="_blank" className={`inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-3 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#232325] active:scale-[0.98] ${FOCUS_RING}`}>
            <ExternalLink className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Preview
          </Link>
          {isLocked ? (
            <Link href={`/p/${proposal.slug}/receipt`} className={`inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10] active:scale-[0.98] ${FOCUS_RING}`}>
              <FileCheck2 className="h-4 w-4" strokeWidth={1.5} />View receipt
            </Link>
          ) : (
            <>
              <button type="button" disabled={saving} onClick={() => handleSave()} className={`inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.14] bg-[#232325] px-4 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] disabled:opacity-50 ${FOCUS_RING}`}>
                <Save className="h-4 w-4 text-[#A1A1A6]" strokeWidth={1.5} />{saving ? "Saving…" : "Save"}
              </button>
              {proposal.status === "draft" && (
                <button type="button" disabled={saving} onClick={() => handleSave("sent")} className={`inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#DCDCE0] active:scale-[0.98] disabled:opacity-50 ${FOCUS_RING}`}>
                  <Send className="h-4 w-4" strokeWidth={1.5} />Publish and send
                </button>
              )}
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {saveMessage && <div className="rounded-[8px] border border-[#4CC38A]/30 bg-[#4CC38A]/10 px-4 py-3 text-[13px] text-[#4CC38A]">{saveMessage}</div>}
        {saveError && <div className="rounded-[8px] border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-3 text-[13px] text-[#E5484D]">{saveError}</div>}

        {isLocked && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#C9A66B]/30 bg-[#19191B] px-6 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A66B]" strokeWidth={1.5} />
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-[#EDEDED]">Proposal locked after client e-signature</p>
                <p className="mt-1 truncate text-[13px] text-[#A1A1A6]">
                  Signed by {proposal.receipt?.signerName} · SHA-256 <span className="font-mono text-[#EDEDED]">{proposal.receipt?.receiptHash.slice(0, 20)}…</span>
                </p>
              </div>
            </div>
            <Link href={`/p/${proposal.slug}/receipt`} className={`inline-flex h-9 shrink-0 items-center rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10] active:scale-[0.98] ${FOCUS_RING}`}>
              Open printable receipt
            </Link>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-8">
            <section className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
              <h2 className="text-[15px] font-medium text-[#EDEDED]">Cover and client details</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {coverFields.map((f) => (
                  <div key={f.key} className={f.span ? "sm:col-span-2" : ""}>
                    <label className="block text-[12px] text-[#85858B]">{f.label}</label>
                    <input
                      type={f.type || "text"}
                      disabled={isLocked}
                      value={(proposal[f.key] as string) || ""}
                      onChange={(e) => patchProposal({ [f.key]: e.target.value })}
                      className={`${STUDIO_INPUT} ${f.mono ? "font-mono sm:text-[13px]" : ""}`}
                    />
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-[15px] font-medium text-[#EDEDED]">Narrative blocks</h2>
                  <p className="mt-1 text-[13px] text-[#85858B]">Sections rendered above the interactive scope table</p>
                </div>
                {!isLocked && (
                  <button type="button" onClick={addBlock} className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] px-3 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] ${FOCUS_RING}`}>
                    <Plus className="h-4 w-4" strokeWidth={1.5} />Add block
                  </button>
                )}
              </div>
              <div className="mt-5 space-y-4">
                {proposal.blocks.map((block, index) => (
                  <div key={block.id} className="rounded-[8px] border border-[#EDEDED]/[0.08] bg-[#141415] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select disabled={isLocked} value={block.type} onChange={(e) => updateBlock(index, { type: e.target.value as BlockType })} className="h-8 rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[16px] text-[#EDEDED] sm:text-[12px]">
                          {BLOCK_TYPES.map((bt) => <option key={bt.value} value={bt.value}>{bt.label}</option>)}
                        </select>
                        <input type="text" disabled={isLocked} value={block.eyebrow} onChange={(e) => updateBlock(index, { eyebrow: e.target.value })} placeholder="01 · Section" className="h-8 w-44 rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 font-mono text-[16px] text-[#A1A1A6] sm:w-48 sm:text-[12px]" />
                      </div>
                      {!isLocked && (
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveBlock(index, -1)} disabled={index === 0} title="Move up" className={`flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#A1A1A6] hover-fine:hover:text-[#EDEDED] active:scale-[0.95] disabled:opacity-30 ${FOCUS_RING}`}>
                            <ArrowUp className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                          <button type="button" onClick={() => moveBlock(index, 1)} disabled={index === proposal.blocks.length - 1} title="Move down" className={`flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#A1A1A6] hover-fine:hover:text-[#EDEDED] active:scale-[0.95] disabled:opacity-30 ${FOCUS_RING}`}>
                            <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                          <button type="button" onClick={() => patchProposal({ blocks: proposal.blocks.filter((_, i) => i !== index) })} title="Delete block" className={`flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#85858B] hover-fine:hover:text-[#E5484D] active:scale-[0.95] ${FOCUS_RING}`}>
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="mt-3 space-y-3">
                      <input type="text" disabled={isLocked} value={block.heading} onChange={(e) => updateBlock(index, { heading: e.target.value })} placeholder="Section headline" className={`${BLOCK_FIELD} h-10 font-medium`} />
                      <textarea rows={3} disabled={isLocked} value={block.body} onChange={(e) => updateBlock(index, { body: e.target.value })} placeholder="Section copy" className={`${BLOCK_FIELD} py-2.5`} />
                      <div>
                        <label className="block text-[12px] text-[#85858B]">Deliverable items (one per line)</label>
                        <textarea rows={2} disabled={isLocked} value={(block.bullets || []).join("\n")} onChange={(e) => updateBlock(index, { bullets: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} placeholder="Deliverable 1&#10;Deliverable 2" className={`${BLOCK_FIELD} mt-2 py-2.5 sm:text-[13px]`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-[15px] font-medium text-[#EDEDED]">Interactive pricing and add-ons</h2>
                  <p className="mt-1 text-[13px] text-[#85858B]">Required scope, client-selectable add-ons, and quantity bounds</p>
                </div>
                {!isLocked && (
                  <button type="button" onClick={addPricingItem} className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] px-3 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] ${FOCUS_RING}`}>
                    <Plus className="h-4 w-4" strokeWidth={1.5} />Add item
                  </button>
                )}
              </div>
              <div className="mt-5 space-y-4">
                {proposal.pricingItems.map((item, idx) => (
                  <div key={item.id} className="rounded-[8px] border border-[#EDEDED]/[0.08] bg-[#141415] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="grid flex-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <label className="block text-[12px] text-[#85858B]">Line item name</label>
                          <input type="text" disabled={isLocked} value={item.name} onChange={(e) => updatePricingItem(idx, { name: e.target.value })} className={`${BLOCK_FIELD} mt-1 h-9 rounded-[6px] font-medium`} />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[12px] text-[#85858B]">Unit price ({proposal.currency})</label>
                          <input type="number" min={0} step="1" disabled={isLocked} value={Math.round(item.unitPriceCents / 100)} onChange={(e) => updatePricingItem(idx, { unitPriceCents: Math.max(0, Math.round(Number(e.target.value) || 0)) * 100 })} className={`${BLOCK_FIELD} mt-1 h-9 rounded-[6px] font-mono tabular-nums`} />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[12px] text-[#85858B]">Cadence</label>
                          <select disabled={isLocked} value={item.billingCycle} onChange={(e) => updatePricingItem(idx, { billingCycle: e.target.value === "monthly" ? "monthly" : "one_time" })} className={`${BLOCK_FIELD} mt-1 h-9 rounded-[6px] px-2 sm:text-[13px]`}>
                            <option value="one_time">One-time</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </div>
                      </div>
                      {!isLocked && proposal.pricingItems.length > 1 && (
                        <button type="button" onClick={() => patchProposal({ pricingItems: proposal.pricingItems.filter((_, i) => i !== idx) })} title="Delete item" className={`mt-5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#19191B] text-[#85858B] hover-fine:hover:text-[#E5484D] active:scale-[0.95] ${FOCUS_RING}`}>
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                    <input type="text" disabled={isLocked} value={item.description} onChange={(e) => updatePricingItem(idx, { description: e.target.value })} placeholder="Short scope description" className={`${BLOCK_FIELD} mt-3 h-9 rounded-[6px] text-[#A1A1A6] sm:text-[13px]`} />
                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#A1A1A6]">
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" disabled={isLocked} checked={item.isOptional} onChange={(e) => updatePricingItem(idx, { isOptional: e.target.checked })} className="accent-[#C9A66B]" />
                        <span>Optional add-on</span>
                      </label>
                      {item.isOptional && (
                        <label className="inline-flex items-center gap-2">
                          <input type="checkbox" disabled={isLocked} checked={item.selectedByDefault} onChange={(e) => updatePricingItem(idx, { selectedByDefault: e.target.checked })} className="accent-[#C9A66B]" />
                          <span>Pre-selected</span>
                        </label>
                      )}
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" disabled={isLocked} checked={item.allowQuantityChange} onChange={(e) => updatePricingItem(idx, { allowQuantityChange: e.target.checked, maxQty: e.target.checked ? Math.max(item.maxQty, 5) : item.quantity })} className="accent-[#C9A66B]" />
                        <span>Adjustable quantity</span>
                      </label>
                      {item.allowQuantityChange && (
                        <div className="flex items-center gap-2 font-mono text-[12px]">
                          <span>Min</span>
                          <input type="number" min={1} max={100} disabled={isLocked} value={item.minQty} onChange={(e) => updatePricingItem(idx, { minQty: Math.max(1, Number(e.target.value) || 1) })} className="h-7 w-14 rounded-[4px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[16px] tabular-nums text-[#EDEDED] sm:text-[12px]" />
                          <span>Max</span>
                          <input type="number" min={item.minQty} max={1000} disabled={isLocked} value={item.maxQty} onChange={(e) => updatePricingItem(idx, { maxQty: Math.max(item.minQty, Number(e.target.value) || item.minQty) })} className="h-7 w-14 rounded-[4px] border border-[#EDEDED]/[0.10] bg-[#19191B] px-2 text-[16px] tabular-nums text-[#EDEDED] sm:text-[12px]" />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="min-w-0 space-y-6 lg:col-span-4">
            <div className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
              <h3 className="text-[15px] font-medium text-[#EDEDED]">Monograph rule and billing</h3>
              <div className="mt-4">
                <label className="block text-[12px] text-[#85858B]">Accent rule</label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ACCENT_KEYS.map((key) => {
                    const accent = ACCENT_THEMES[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={isLocked}
                        onClick={() => patchProposal({ coverAccent: key })}
                        className={`inline-flex h-8 items-center gap-2 rounded-[6px] border px-3 text-[12px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] ${FOCUS_RING} ${
                          proposal.coverAccent === key ? "border-[#C9A66B] bg-[#232325] text-[#EDEDED]" : "border-[#EDEDED]/[0.08] bg-[#141415] text-[#A1A1A6] hover-fine:hover:text-[#EDEDED]"
                        }`}
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent.swatchHex }} />
                        {accent.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] text-[#85858B]">Currency</label>
                  <select disabled={isLocked} value={proposal.currency} onChange={(e) => patchProposal({ currency: e.target.value })} className={`${STUDIO_INPUT_SM} px-2`}>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] text-[#85858B]">Deposit (%)</label>
                  <input type="number" min={0} max={100} disabled={isLocked} value={proposal.depositPercent} onChange={(e) => patchProposal({ depositPercent: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))) })} className={`${STUDIO_INPUT_SM} font-mono tabular-nums`} />
                </div>
                <div>
                  <label className="block text-[12px] text-[#85858B]">Tax rate (%)</label>
                  <input type="number" min={0} max={100} step="0.25" disabled={isLocked} value={(proposal.taxBps / 100).toString()} onChange={(e) => patchProposal({ taxBps: Math.round(Math.max(0, Math.min(100, Number(e.target.value) || 0)) * 100) })} className={`${STUDIO_INPUT_SM} font-mono tabular-nums`} />
                </div>
                <div>
                  <label className="block text-[12px] text-[#85858B]">Valid until</label>
                  <input type="date" disabled={isLocked} value={proposal.validUntil || ""} onChange={(e) => patchProposal({ validUntil: e.target.value || null })} className={`${STUDIO_INPUT_SM} px-2 font-mono sm:text-[12px]`} />
                </div>
              </div>

              <div className="mt-5 space-y-3 border-t border-[#EDEDED]/[0.08] pt-5">
                <div>
                  <label className="block text-[12px] text-[#85858B]">Studio name</label>
                  <input type="text" disabled={isLocked} value={proposal.agencyName} onChange={(e) => patchProposal({ agencyName: e.target.value })} className={STUDIO_INPUT_SM} />
                </div>
                <div>
                  <label className="block text-[12px] text-[#85858B]">Studio website</label>
                  <input type="url" disabled={isLocked} value={proposal.agencyWebsite} onChange={(e) => patchProposal({ agencyWebsite: e.target.value })} placeholder="https://studionorth.co" className={STUDIO_INPUT_SM} />
                </div>
              </div>
            </div>

            {livePreviewTotals && (
              <div className="rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
                <p className="text-[12px] text-[#85858B]">Default selection ledger</p>
                <div className="mt-4 space-y-3 text-[13px]">
                  <div className="flex justify-between gap-3 text-[#A1A1A6]">
                    <span>Subtotal</span>
                    <span className="whitespace-nowrap font-mono tabular-nums text-[#EDEDED]">{formatCentsExact(livePreviewTotals.subtotalCents, proposal.currency)}</span>
                  </div>
                  {livePreviewTotals.taxBps > 0 && (
                    <div className="flex justify-between gap-3 text-[#A1A1A6]">
                      <span>Tax ({formatTaxBps(livePreviewTotals.taxBps)})</span>
                      <span className="whitespace-nowrap font-mono tabular-nums text-[#EDEDED]">{formatCentsExact(livePreviewTotals.taxCents, proposal.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 border-t border-[#EDEDED]/[0.08] pt-3 text-[14px] font-medium text-[#EDEDED]">
                    <span>Estimated total</span>
                    <span className="whitespace-nowrap font-mono tabular-nums">{formatCentsExact(livePreviewTotals.totalCents, proposal.currency)}</span>
                  </div>
                  <div className="h-px w-full bg-[#C9A66B]/40" />
                  <div className="flex items-baseline justify-between gap-3 pt-1">
                    <span className="text-[#A1A1A6]">{proposal.depositPercent}% deposit on signing</span>
                    <span className="whitespace-nowrap font-mono text-[18px] font-medium tabular-nums text-[#C9A66B]">{formatCentsExact(livePreviewTotals.depositCents, proposal.currency)}</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
    </StudioShell>
  );
}
