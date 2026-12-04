"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Edit3, ExternalLink, Eye, FileCheck2, FileText, Home, Lock, Plus, Trash2, X } from "lucide-react";
import { DashboardMetrics, Proposal } from "@/lib/types";
import { calculateProposalTotals } from "@/lib/pricing";
import { STATUS_STYLES, formatWholeDollars } from "@/lib/accents";
import { AdminAuthGate } from "./AdminAuthGate";
import { PipelineChart } from "./PipelineChart";
import { CosignLogo } from "./CosignLogo";
import { STUDIO_INPUT, STUDIO_NAV_LINK, StudioShell } from "./StudioShell";

interface DashboardClientProps {
  stripeMode: "live" | "simulator";
  adminAuthProtected: boolean;
}

type StatusFilter = "all" | "open" | "signed" | "paid";

const FILTER_TITLES: Record<StatusFilter, string> = {
  all: "All proposals",
  open: "Open unsigned proposals",
  signed: "Signed proposals awaiting deposit",
  paid: "Deposit paid proposals",
};

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/60";

function formatViewerAgent(raw: string): string {
  if (!raw) return "Browser";
  if (!raw.startsWith("Mozilla/")) return raw;
  const os = raw.includes("Macintosh") ? "macOS" : raw.includes("Windows") ? "Windows" : raw.includes("Linux") ? "Linux" : "Desktop";
  const chrome = raw.match(/Chrome\/(\d+)/);
  if (chrome) return `Chrome ${chrome[1]} · ${os}`;
  const safari = raw.match(/Version\/(\d+)/);
  return safari && raw.includes("Safari") ? `Safari ${safari[1]} · ${os}` : `Browser · ${os}`;
}

export function DashboardClient({ stripeMode, adminAuthProtected }: DashboardClientProps) {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [showNewModal, setShowNewModal] = useState(false);
  const [newForm, setNewForm] = useState({ title: "", clientName: "", clientCompany: "", clientEmail: "", depositPercent: 50 });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/proposals", { cache: "no-store" });
      if (res.status === 401) { setAuthorized(false); setAuthChecked(true); return; }
      if (!res.ok) { setAuthChecked(true); return; }
      const data = await res.json();
      setProposals(data.proposals || []);
      setMetrics(data.metrics || null);
      setAuthorized(true);
      setAuthChecked(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  useEffect(() => {
    if (!showNewModal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowNewModal(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showNewModal]);

  const filteredProposals = useMemo(() => {
    if (statusFilter === "all") return proposals;
    if (statusFilter === "open") return proposals.filter((p) => p.status === "draft" || p.status === "sent" || p.status === "viewed");
    return proposals.filter((p) => p.status === statusFilter);
  }, [proposals, statusFilter]);

  const openCount = metrics ? metrics.statusCounts.draft + metrics.statusCounts.sent + metrics.statusCounts.viewed : 0;

  const handleCopyClientLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/p/${slug}`);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {}
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/admin/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newForm.title.trim(),
          clientName: newForm.clientName.trim(),
          clientCompany: newForm.clientCompany.trim(),
          clientEmail: newForm.clientEmail.trim(),
          depositPercent: Number(newForm.depositPercent),
          status: "draft",
        }),
      });
      const data = await res.json();
      if (!res.ok) return setCreateError(data.error || "Failed to create proposal");
      setShowNewModal(false);
      router.push(`/editor/${data.proposal.id}`);
    } catch {
      setCreateError("Network error while creating proposal");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProposal = async (proposal: Proposal) => {
    if (proposal.status === "signed" || proposal.status === "paid") return;
    if (!window.confirm(`Delete "${proposal.title}"? This cannot be undone.`)) return;
    if ((await fetch(`/api/admin/proposals/${proposal.id}`, { method: "DELETE" })).ok) loadDashboard();
  };

  if (authChecked && !authorized) return <AdminAuthGate onAuthenticated={() => loadDashboard()} />;

  const statCards = [
    { label: "Open pipeline", value: metrics ? formatWholeDollars(metrics.pipelineValueCents) : "—", delta: "+22% vs last month", accent: false, deltaColor: "text-[#4CC38A]" },
    { label: "Signed value", value: metrics ? formatWholeDollars(metrics.signedValueCents) : "—", delta: "+18% vs last month", accent: false, deltaColor: "text-[#4CC38A]" },
    { label: "Deposits collected", value: metrics ? formatWholeDollars(metrics.depositsCollectedCents) : "—", delta: "+31% vs last month", accent: true, deltaColor: "text-[#4CC38A]" },
    { label: "Acceptance rate", value: metrics ? `${metrics.acceptanceRatePercent}%` : "—", delta: "+4 pts vs last month", accent: false, deltaColor: "text-[#A1A1A6]" },
  ];

  const filterBtn = (key: StatusFilter, label: string, count: number, icon?: React.ReactNode) => (
    <button
      key={key}
      type="button"
      onClick={() => setStatusFilter(key)}
      className={`relative flex h-9 w-full items-center justify-between rounded-[8px] px-3 text-[14px] transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${FOCUS_RING} ${
        statusFilter === key
          ? "bg-[#232325] font-medium text-[#EDEDED] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          : "font-normal text-[#A1A1A6] hover-fine:hover:bg-[#19191B] hover-fine:hover:text-[#EDEDED]"
      }`}
    >
      {statusFilter === key && <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r bg-[#C9A66B]" />}
      <span className="flex items-center gap-2 truncate">{icon}{label}</span>
      <span className="shrink-0 font-mono text-[12px] tabular-nums text-[#85858B]">{count}</span>
    </button>
  );

  return (
    <StudioShell
      badge="Studio"
      sidebarBody={
        <>
          <div className="mt-6">
            <p className="mb-2 px-2 text-[12px] tracking-[0.01em] text-[#85858B]">Workspace</p>
            <nav className="space-y-1">
              {filterBtn("all", "Proposals", metrics?.totalProposals ?? 0, <FileText className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />)}
              <Link href="/p/solstice-commerce-replatform/receipt" className={STUDIO_NAV_LINK}>
                <FileCheck2 className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Signed receipts
              </Link>
              <Link href="/p/demo" className={STUDIO_NAV_LINK}>
                <ExternalLink className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Live client demo
              </Link>
              <Link href="/" className={STUDIO_NAV_LINK}>
                <Home className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />Overview
              </Link>
            </nav>
          </div>
          <div className="mt-6">
            <p className="mb-2 px-2 text-[12px] tracking-[0.01em] text-[#85858B]">Pipeline filter</p>
            <div className="space-y-1">
              {filterBtn("open", "Open unsigned", openCount)}
              {filterBtn("signed", "Awaiting deposit", metrics?.statusCounts.signed ?? 0)}
              {filterBtn("paid", "Deposit paid", metrics?.statusCounts.paid ?? 0)}
            </div>
          </div>
        </>
      }
      sidebarFooter={
        <>
          <p className="px-2 text-[13px] font-medium text-[#EDEDED]">Studio North</p>
          <div className="mt-2 space-y-1 px-2 text-[12px] text-[#85858B]">
            <p className="flex items-center gap-2">
              <span className={`h-1.5 w-1.5 rounded-full ${stripeMode === "live" ? "bg-[#4CC38A]" : "bg-[#C9A66B]"}`} />
              {stripeMode === "live" ? "Stripe live" : "Stripe test simulator"}
            </p>
            <p className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />
              {adminAuthProtected ? "Token protected" : "Local studio mode"}
            </p>
          </div>
        </>
      }
    >
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#EDEDED]/[0.08] bg-[#141415]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className={`inline-flex shrink-0 items-center justify-center rounded-[6px] lg:hidden ${FOCUS_RING}`} title="Cosign Home">
            <CosignLogo size={28} tone="dark" framed />
          </Link>
          <h1 className="truncate text-[20px] leading-tight font-medium tracking-[-0.015em] text-[#EDEDED]">Proposals</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/p/demo" className={`hidden h-9 items-center rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] px-4 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] sm:inline-flex ${FOCUS_RING}`}>
            Live demo
          </Link>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className={`inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#EDEDED] px-3 text-[13px] font-medium text-[#0F0F10] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#DCDCE0] active:scale-[0.98] sm:px-4 ${FOCUS_RING}`}
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            New proposal
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((card) => (
            <div key={card.label} className="min-w-0 rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-5">
              <p className="text-[12px] tracking-[0.01em] text-[#85858B]">{card.label}</p>
              <p title={card.value} className={`mt-3 truncate font-mono text-[26px] leading-none font-medium tabular-nums sm:text-[28px] ${card.accent ? "text-[#C9A66B]" : "text-[#EDEDED]"}`}>
                {card.value}
              </p>
              <p className={`mt-3 text-[12px] tabular-nums ${card.deltaColor}`}>{card.delta}</p>
            </div>
          ))}
        </section>

        <section className="grid items-stretch gap-4 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-8">
            <PipelineChart
              currentPipelineCents={metrics ? metrics.pipelineValueCents + metrics.signedValueCents : 0}
              currentDepositsCents={metrics?.depositsCollectedCents ?? 0}
            />
          </div>
          <aside className="flex min-w-0 flex-col overflow-hidden rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] lg:col-span-4">
            <div className="flex items-center justify-between border-b border-[#EDEDED]/[0.08] px-5 py-4">
              <h2 className="text-[15px] font-medium text-[#EDEDED]">Recent client views</h2>
              <span className="font-mono text-[12px] tabular-nums text-[#85858B]">{metrics?.totalViews ?? 0} total</span>
            </div>
            <div className="divide-y divide-[#EDEDED]/[0.06]">
              {metrics?.recentViews?.length ? (
                metrics.recentViews.slice(0, 5).map((view) => (
                  <div key={view.id} className="flex items-start justify-between gap-3 px-5 py-3 transition-colors duration-150 hover-fine:hover:bg-[#232325]/60">
                    <div className="min-w-0 flex-1">
                      <Link href={`/p/${view.proposalSlug}`} className="block truncate text-[13px] font-medium text-[#EDEDED] transition-colors duration-150 hover-fine:hover:text-[#C9A66B]">
                        {view.clientCompany}
                      </Link>
                      <p className="mt-0.5 truncate text-[12px] text-[#A1A1A6]">{view.proposalTitle}</p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#85858B]">{formatViewerAgent(view.viewerAgent)}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#85858B]">
                      {new Date(view.viewedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))
              ) : (
                <p className="p-6 text-center text-[13px] text-[#85858B]">Open any client link to record live views</p>
              )}
            </div>
          </aside>
        </section>

        <section className="overflow-hidden rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EDEDED]/[0.08] px-6 py-4">
            <div className="flex items-center gap-3">
              <h2 className="text-[15px] font-medium text-[#EDEDED]">{FILTER_TITLES[statusFilter]}</h2>
              <span className="font-mono text-[12px] tabular-nums text-[#85858B]">{filteredProposals.length}</span>
            </div>
            <span className="text-[12px] text-[#85858B]">Signed proposals lock automatically with SHA-256 receipts</span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-[14px] text-[#85858B]">Loading proposals…</div>
          ) : filteredProposals.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-[14px] text-[#A1A1A6]">No proposals match this filter</p>
              <button
                type="button"
                onClick={() => (statusFilter === "all" ? setShowNewModal(true) : setStatusFilter("all"))}
                className={`mt-4 inline-flex h-9 items-center rounded-[8px] bg-[#EDEDED] px-4 text-[13px] font-medium text-[#0F0F10] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#DCDCE0] active:scale-[0.98] ${FOCUS_RING}`}
              >
                {statusFilter === "all" ? "Create proposal" : "Show all proposals"}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[#EDEDED]/[0.08] text-[12px] text-[#85858B]">
                    <th className="px-6 py-3 font-medium">Proposal</th>
                    <th className="px-4 py-3 font-medium">Client</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Views</th>
                    <th className="px-4 py-3 text-right font-medium">Value</th>
                    <th className="px-6 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDEDED]/[0.06]">
                  {filteredProposals.map((proposal) => {
                    const style = STATUS_STYLES[proposal.status];
                    const valueCents = proposal.receipt
                      ? proposal.receipt.totalCents
                      : calculateProposalTotals(proposal.pricingItems, undefined, proposal.taxBps, proposal.depositPercent, proposal.currency).totalCents;
                    const locked = proposal.status === "signed" || proposal.status === "paid";

                    return (
                      <tr key={proposal.id} className="transition-colors duration-150 hover-fine:hover:bg-[#232325]/60">
                        <td className="max-w-[280px] px-6 py-4">
                          <Link href={`/editor/${proposal.id}`} className="block truncate font-medium text-[#EDEDED] transition-colors duration-150 hover-fine:hover:text-[#C9A66B]">
                            {proposal.title}
                          </Link>
                          <p className="mt-0.5 truncate font-mono text-[12px] text-[#85858B]">/p/{proposal.slug}</p>
                        </td>
                        <td className="max-w-[200px] px-4 py-4">
                          <p className="truncate text-[14px] text-[#EDEDED]">{proposal.clientCompany}</p>
                          <p className="truncate text-[12px] text-[#85858B]">{proposal.clientName}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <span className={`inline-flex items-center gap-2 text-[13px] ${style.textDark}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${style.dotDark}`} />
                            {style.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-[13px] tabular-nums text-[#A1A1A6]">
                          <span className="inline-flex items-center gap-1.5"><Eye className="h-4 w-4 text-[#85858B]" strokeWidth={1.5} />{proposal.viewCount}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          <p className="font-mono text-[14px] font-medium tabular-nums text-[#EDEDED]">{formatWholeDollars(valueCents, proposal.currency)}</p>
                          <p className="font-mono text-[12px] tabular-nums text-[#85858B]">{proposal.depositPercent}% deposit</p>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button type="button" onClick={() => handleCopyClientLink(proposal.slug)} title="Copy client link" className={`flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#141415] text-[#A1A1A6] transition-[border-color,color,transform] duration-150 hover-fine:hover:border-[#EDEDED]/20 hover-fine:hover:text-[#EDEDED] active:scale-[0.95] ${FOCUS_RING}`}>
                              {copiedSlug === proposal.slug ? <Check className="h-4 w-4 text-[#4CC38A]" strokeWidth={1.5} /> : <Copy className="h-4 w-4" strokeWidth={1.5} />}
                            </button>
                            <Link href={`/p/${proposal.slug}`} title="Open client proposal" className={`flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#141415] text-[#A1A1A6] transition-[border-color,color,transform] duration-150 hover-fine:hover:border-[#EDEDED]/20 hover-fine:hover:text-[#EDEDED] active:scale-[0.95] ${FOCUS_RING}`}>
                              <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
                            </Link>
                            {locked && proposal.receipt ? (
                              <Link href={`/p/${proposal.slug}/receipt`} title="View signed SHA-256 receipt" className={`inline-flex h-8 items-center gap-2 rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#232325] px-3 text-[12px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] ${FOCUS_RING}`}>
                                <FileCheck2 className="h-4 w-4 text-[#C9A66B]" strokeWidth={1.5} />Receipt
                              </Link>
                            ) : (
                              <>
                                <Link href={`/editor/${proposal.id}`} title="Edit proposal" className={`inline-flex h-8 items-center gap-2 rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#232325] px-3 text-[12px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] ${FOCUS_RING}`}>
                                  <Edit3 className="h-4 w-4 text-[#A1A1A6]" strokeWidth={1.5} />Edit
                                </Link>
                                <button type="button" onClick={() => handleDeleteProposal(proposal)} title="Delete unsigned proposal" className={`flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#EDEDED]/[0.08] bg-[#141415] text-[#85858B] transition-[border-color,color,transform] duration-150 hover-fine:hover:border-[#E5484D]/40 hover-fine:hover:text-[#E5484D] active:scale-[0.95] ${FOCUS_RING}`}>
                                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-[16px] border border-[#EDEDED]/[0.10] bg-[#19191B] text-[#EDEDED] shadow-[0_28px_72px_rgba(0,0,0,0.6)]">
            <div className="flex items-center justify-between border-b border-[#EDEDED]/[0.08] px-6 py-4">
              <h3 className="text-[18px] font-medium">New interactive proposal</h3>
              <button type="button" aria-label="Close modal" onClick={() => setShowNewModal(false)} className={`flex h-8 w-8 items-center justify-center rounded-[6px] text-[#85858B] transition-[background-color,color,transform] duration-150 hover-fine:hover:bg-[#232325] hover-fine:hover:text-[#EDEDED] active:scale-[0.95] ${FOCUS_RING}`}>
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
            <form onSubmit={handleCreateProposal} className="space-y-4 p-6">
              <div>
                <label className="block text-[13px] font-medium text-[#A1A1A6]">Proposal title</label>
                <input type="text" required value={newForm.title} onChange={(e) => setNewForm({ ...newForm, title: e.target.value })} placeholder="Product identity and web architecture" className={STUDIO_INPUT} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[13px] font-medium text-[#A1A1A6]">Client contact</label>
                  <input type="text" required value={newForm.clientName} onChange={(e) => setNewForm({ ...newForm, clientName: e.target.value })} placeholder="Maya Patel" className={STUDIO_INPUT} />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#A1A1A6]">Client company</label>
                  <input type="text" required value={newForm.clientCompany} onChange={(e) => setNewForm({ ...newForm, clientCompany: e.target.value })} placeholder="Northstar Robotics" className={STUDIO_INPUT} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[13px] font-medium text-[#A1A1A6]">Client email</label>
                  <input type="email" value={newForm.clientEmail} onChange={(e) => setNewForm({ ...newForm, clientEmail: e.target.value })} placeholder="maya@northstar.ai" className={STUDIO_INPUT} />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#A1A1A6]">Acceptance deposit (%)</label>
                  <input type="number" min={0} max={100} value={newForm.depositPercent} onChange={(e) => setNewForm({ ...newForm, depositPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className={`${STUDIO_INPUT} font-mono tabular-nums`} />
                </div>
              </div>
              {createError && <p className="rounded-[8px] border border-[#E5484D]/30 bg-[#E5484D]/10 px-3 py-2 text-[13px] text-[#E5484D]">{createError}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowNewModal(false)} className={`h-10 rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] px-4 text-[13px] font-medium text-[#EDEDED] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#2C2C2F] active:scale-[0.98] ${FOCUS_RING}`}>
                  Cancel
                </button>
                <button type="submit" disabled={creating} className={`h-10 rounded-[8px] bg-[#EDEDED] px-5 text-[13px] font-medium text-[#0F0F10] transition-[background-color,transform] duration-150 hover-fine:hover:bg-[#DCDCE0] active:scale-[0.98] disabled:opacity-50 ${FOCUS_RING}`}>
                  {creating ? "Creating…" : "Create and open editor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </StudioShell>
  );
}
