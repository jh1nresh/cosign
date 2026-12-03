"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  Lock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { DashboardMetrics, Proposal } from "@/lib/types";
import { calculateProposalTotals, formatCents } from "@/lib/pricing";
import { STATUS_STYLES } from "@/lib/accents";
import { AdminAuthGate } from "./AdminAuthGate";

interface DashboardClientProps {
  stripeMode: "live" | "simulator";
  adminAuthProtected: boolean;
}

export function DashboardClient({
  stripeMode,
  adminAuthProtected,
}: DashboardClientProps) {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // New proposal modal state
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newClientName, setNewClientName] = useState("");
  const [newClientCompany, setNewClientCompany] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newDepositPercent, setNewDepositPercent] = useState(50);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/proposals", { cache: "no-store" });
      if (res.status === 401) {
        setAuthorized(false);
        setAuthChecked(true);
        return;
      }
      if (!res.ok) {
        setAuthChecked(true);
        return;
      }
      const data = await res.json();
      setProposals(data.proposals || []);
      setMetrics(data.metrics || null);
      setAuthorized(true);
      setAuthChecked(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCopyClientLink = async (slug: string) => {
    const url = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // ignore clipboard errors in headless environments
    }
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
          title: newTitle.trim(),
          clientName: newClientName.trim(),
          clientCompany: newClientCompany.trim(),
          clientEmail: newClientEmail.trim(),
          depositPercent: Number(newDepositPercent),
          status: "draft",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Failed to create proposal.");
        return;
      }
      setShowNewModal(false);
      router.push(`/editor/${data.proposal.id}`);
    } catch {
      setCreateError("Network error while creating proposal.");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProposal = async (proposal: Proposal) => {
    if (proposal.status === "signed" || proposal.status === "paid") return;
    if (!window.confirm(`Delete "${proposal.title}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/admin/proposals/${proposal.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      loadDashboard();
    }
  };

  if (authChecked && !authorized) {
    return <AdminAuthGate onAuthenticated={() => loadDashboard()} />;
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D8] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#14532D] font-editorial text-lg font-medium text-[#FAF9F6]">
                C
              </span>
              <span className="text-base font-bold tracking-tight">Cosine</span>
            </Link>
            <span className="text-[#D6CFC4]">/</span>
            <span className="text-sm font-medium text-[#57534E]">
              Agency Studio
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-[#E5E0D8] bg-white px-3 py-1 font-mono text-[11px] text-[#57534E] sm:inline-flex">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  stripeMode === "live" ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              />
              {stripeMode === "live"
                ? "Stripe Live"
                : "Stripe Test-Mode Simulator"}
            </span>
            {!adminAuthProtected && (
              <span className="hidden rounded-full border border-[#E5E0D8] bg-[#F2EFE9] px-2.5 py-1 font-mono text-[10px] text-[#57534E] md:inline-block">
                Local Studio Mode
              </span>
            )}
            <Link
              href="/p/demo"
              className="rounded-lg border border-[#D6CFC4] bg-white px-3 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
            >
              View Live Demo
            </Link>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FAF9F6] transition hover:bg-[#0F3F22]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Proposal
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-10">
        {/* Page Heading */}
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs tracking-[0.16em] text-[#14532D] uppercase">
              STUDIO NORTH · PIPELINE &amp; CLOSING DESK
            </p>
            <h1 className="mt-1.5 font-editorial text-4xl font-normal tracking-tight text-[#141413]">
              Proposals &amp; Deposits
            </h1>
          </div>
          <p className="font-mono text-xs text-[#57534E]">
            {metrics ? `${metrics.totalProposals} proposals · ${metrics.totalViews} total client views` : "Loading studio metrics…"}
          </p>
        </div>

        {/* 4-Card Architectural Metrics Bar */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#DDD6CA] bg-white p-5">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[#57534E] uppercase">
              Open Pipeline Value
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141413]">
              {metrics ? formatCents(metrics.pipelineValueCents) : "—"}
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              {metrics
                ? `${metrics.statusCounts.draft + metrics.statusCounts.sent + metrics.statusCounts.viewed} active unsigned`
                : "Calculating"}
            </p>
          </div>

          <div className="rounded-xl border border-[#DDD6CA] bg-white p-5">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[#57534E] uppercase">
              Signed Contract Value
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#14532D]">
              {metrics ? formatCents(metrics.signedValueCents) : "—"}
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              {metrics
                ? `${metrics.statusCounts.signed + metrics.statusCounts.paid} locked with SHA-256`
                : "Calculating"}
            </p>
          </div>

          <div className="rounded-xl border border-[#DDD6CA] bg-white p-5">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[#57534E] uppercase">
              Deposits Collected
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141413]">
              {metrics ? formatCents(metrics.depositsCollectedCents) : "—"}
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              {metrics ? `${metrics.statusCounts.paid} paid via Stripe` : "Calculating"}
            </p>
          </div>

          <div className="rounded-xl border border-[#DDD6CA] bg-white p-5">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[#57534E] uppercase">
              Acceptance Rate
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#141413]">
              {metrics ? `${metrics.acceptanceRatePercent}%` : "—"}
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              Signed / sent proposals
            </p>
          </div>
        </section>

        {/* Main Content Grid: Proposals Table + Live View Telemetry */}
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Proposals Table */}
          <section className="lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white">
              <div className="flex items-center justify-between border-b border-[#E5E0D8] bg-[#F2EFE9]/70 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[#141413]">
                  All Proposals
                </h2>
                <span className="font-mono text-[11px] text-[#57534E]">
                  Click Edit to customize blocks &amp; add-ons
                </span>
              </div>

              {loading ? (
                <div className="p-8 text-center text-sm text-[#57534E]">
                  Loading proposals…
                </div>
              ) : proposals.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm text-[#57534E]">No proposals yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowNewModal(true)}
                    className="mt-3 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Create Your First Proposal
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#EFECE6]">
                  {proposals.map((proposal) => {
                    const style = STATUS_STYLES[proposal.status];
                    const valueCents = proposal.receipt
                      ? proposal.receipt.totalCents
                      : calculateProposalTotals(
                          proposal.pricingItems,
                          undefined,
                          proposal.taxBps,
                          proposal.depositPercent,
                          proposal.currency
                        ).totalCents;
                    const locked =
                      proposal.status === "signed" || proposal.status === "paid";

                    return (
                      <div
                        key={proposal.id}
                        className="flex flex-col justify-between gap-4 px-5 py-4 transition hover:bg-[#FAF9F6] sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/editor/${proposal.id}`}
                              className="truncate text-sm font-semibold text-[#141413] hover:text-[#14532D]"
                            >
                              {proposal.title}
                            </Link>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${style.badge}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                              />
                              {style.label}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#57534E]">
                            <span>
                              {proposal.clientCompany} ({proposal.clientName})
                            </span>
                            <span>·</span>
                            <span className="font-mono text-[11px]">
                              /p/{proposal.slug}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Eye className="h-3 w-3 text-[#78716C]" />
                              {proposal.viewCount} views
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                          <div className="text-right">
                            <p className="font-mono text-sm font-semibold tabular-nums text-[#141413]">
                              {formatCents(valueCents, proposal.currency)}
                            </p>
                            <p className="font-mono text-[10px] text-[#78716C]">
                              {proposal.depositPercent}% deposit
                            </p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyClientLink(proposal.slug)}
                              title="Copy client link"
                              className="rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#57534E] transition hover:border-[#141413] hover:text-[#141413]"
                            >
                              {copiedSlug === proposal.slug ? (
                                <Check className="h-3.5 w-3.5 text-[#14532D]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <Link
                              href={`/p/${proposal.slug}`}
                              title="Open client proposal"
                              className="rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#57534E] transition hover:border-[#141413] hover:text-[#141413]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                            {locked && proposal.receipt ? (
                              <Link
                                href={`/p/${proposal.slug}/receipt`}
                                title="View signed SHA-256 receipt"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7]"
                              >
                                <FileCheck2 className="h-3.5 w-3.5" />
                                Receipt
                              </Link>
                            ) : (
                              <>
                                <Link
                                  href={`/editor/${proposal.id}`}
                                  title="Edit proposal"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC4] bg-white px-2.5 py-2 text-xs font-semibold text-[#141413] hover:border-[#141413]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  Edit
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProposal(proposal)}
                                  title="Delete unsigned proposal"
                                  className="rounded-lg border border-[#E5E0D8] bg-white p-2 text-[#78716C] transition hover:border-red-300 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Live View Telemetry Feed */}
          <aside className="lg:col-span-4">
            <div className="overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white">
              <div className="flex items-center justify-between border-b border-[#E5E0D8] bg-[#F2EFE9]/70 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[#141413]">
                  Live Client View Tracker
                </h2>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#14532D]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  LIVE
                </span>
              </div>

              <div className="divide-y divide-[#EFECE6]">
                {metrics?.recentViews && metrics.recentViews.length > 0 ? (
                  metrics.recentViews.map((view) => (
                    <div key={view.id} className="px-5 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/p/${view.proposalSlug}`}
                          className="truncate text-xs font-semibold text-[#141413] hover:text-[#14532D]"
                        >
                          {view.clientCompany}
                        </Link>
                        <span className="shrink-0 font-mono text-[10px] text-[#78716C]">
                          {new Date(view.viewedAt).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#57534E]">
                        {view.proposalTitle}
                      </p>
                      <p className="mt-1 truncate font-mono text-[10px] text-[#A8A29E]">
                        {view.viewerAgent}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="p-6 text-center text-xs text-[#78716C]">
                    Open any client link to record live views.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-[#E5E0D8] bg-[#F2EFE9]/60 p-5 text-xs text-[#57534E]">
              <div className="flex items-center gap-2 font-semibold text-[#141413]">
                <Lock className="h-3.5 w-3.5 text-[#14532D]" />
                Post-Signature Immutability
              </div>
              <p className="mt-1.5 leading-relaxed">
                Signed and paid proposals are cryptographically locked. Editing
                or deleting them is rejected at the API and database layer to
                preserve the SHA-256 acceptance certificate.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* New Proposal Creation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] px-6 py-4">
              <h3 className="font-editorial text-2xl font-normal text-[#141413]">
                New Interactive Proposal
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-[#78716C] hover:bg-[#F2EFE9] hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProposal} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-[#141413]">
                  Proposal Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Product Identity & Web Architecture"
                  className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#14532D] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#141413]">
                    Client Contact Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Maya Patel"
                    className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#14532D] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413]">
                    Client Company *
                  </label>
                  <input
                    type="text"
                    required
                    value={newClientCompany}
                    onChange={(e) => setNewClientCompany(e.target.value)}
                    placeholder="Northstar Robotics"
                    className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#14532D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#141413]">
                    Client Email
                  </label>
                  <input
                    type="email"
                    value={newClientEmail}
                    onChange={(e) => setNewClientEmail(e.target.value)}
                    placeholder="maya@northstar.ai"
                    className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#14532D] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413]">
                    Acceptance Deposit (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newDepositPercent}
                    onChange={(e) =>
                      setNewDepositPercent(
                        Math.max(0, Math.min(100, Number(e.target.value) || 0))
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 font-mono text-sm focus:border-[#14532D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {createError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {createError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-xl border border-[#D6CFC4] px-4 py-2 text-xs font-semibold text-[#57534E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-[#14532D] px-5 py-2 text-xs font-semibold text-[#FAF9F6] hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {creating ? "Creating…" : "Create & Open Editor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
