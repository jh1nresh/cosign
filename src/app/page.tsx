import Link from "next/link";
import {
  ArrowRight,
  Check,
  CreditCard,
  FileSignature,
  LayoutDashboard,
  Lock,
  Server,
  Sparkles,
  Terminal,
} from "lucide-react";
import { LandingMiniProposal } from "@/components/LandingMiniProposal";

const COMPARISON_ROWS = [
  {
    feature: "Interactive Web Proposals & Selectable Add-Ons",
    cosine: "Included (Free)",
    qwilr: "$35–$59 / user / mo",
    pandadoc: "$49 / user / mo",
  },
  {
    feature: "Integer-Cent Pricing & Tamper-Proof Server Math",
    cosine: "Built-in",
    qwilr: "Client-side only",
    pandadoc: "Basic tables",
  },
  {
    feature: "E-Signature + Canonical SHA-256 Receipt Lock",
    cosine: "Included",
    qwilr: "Included",
    pandadoc: "Included",
  },
  {
    feature: "Instant Stripe Deposit Checkout on Signing",
    cosine: "0% Cosine fee",
    qwilr: "Business ($59/seat)",
    pandadoc: "Business ($49/seat)",
  },
  {
    feature: "Self-Host via Docker / SQLite / PostgreSQL",
    cosine: "AGPL-3.0 Open Source",
    qwilr: "Closed SaaS",
    pandadoc: "Closed SaaS",
  },
  {
    feature: "5-Person Agency Annual Cost",
    cosine: "$0 self-host · $348 Cloud Pro",
    qwilr: "$2,100 – $3,540 / yr",
    pandadoc: "$2,940 / yr",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Architectural Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D8] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#14532D] font-editorial text-lg font-medium text-[#FAF9F6]">
              C
            </span>
            <div className="leading-none">
              <span className="text-base font-bold tracking-tight text-[#141413]">
                Cosine
              </span>
              <span className="ml-2 hidden rounded border border-[#E5E0D8] bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[10px] text-[#57534E] sm:inline-block">
                AGPL-3.0
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#57534E] md:flex">
            <a href="#architecture" className="transition hover:text-[#141413]">
              Architecture
            </a>
            <a href="#comparison" className="transition hover:text-[#141413]">
              vs Qwilr &amp; PandaDoc
            </a>
            <a href="#pricing" className="transition hover:text-[#141413]">
              Open-Core Pricing
            </a>
            <Link href="/p/demo" className="transition hover:text-[#141413]">
              Live Demo
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC4] bg-white px-3.5 py-2 text-xs font-semibold text-[#141413] transition hover:border-[#141413]"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Agency Studio
            </Link>
            <Link
              href="/p/demo"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FAF9F6] transition hover:bg-[#0F3F22]"
            >
              Open Demo
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Editorial Hero + Live Interactive Mini-Proposal */}
      <section className="mx-auto max-w-6xl px-6 pt-14 pb-20 lg:pt-20">
        <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6 lg:pt-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DDD6CA] bg-white px-3 py-1 font-mono text-[11px] font-medium text-[#14532D]">
              <Sparkles className="h-3.5 w-3.5" />
              OPEN-SOURCE QWILR &amp; PANDADOC ALTERNATIVE
            </div>

            <h1 className="mt-6 font-editorial text-5xl leading-[1.06] font-normal tracking-tight text-[#141413] sm:text-6xl">
              Proposals built like{" "}
              <span className="italic text-[#14532D]">architecture</span>, signed
              and funded in one link.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#57534E] sm:text-lg">
              Stop paying $49–$59 per seat every month to send static PDFs.
              Cosine gives agencies and studios interactive web proposals with
              selectable scope add-ons, tamper-evident SHA-256 e-signatures, and
              instant Stripe deposit checkout—self-hosted in 60 seconds.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/p/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-[#14532D] px-5 py-3 text-sm font-semibold text-[#FAF9F6] shadow-sm transition hover:bg-[#0F3F22]"
              >
                Explore Live Client Proposal
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D6CFC4] bg-white px-5 py-3 text-sm font-semibold text-[#141413] transition hover:border-[#141413]"
              >
                <LayoutDashboard className="h-4 w-4" />
                Open Agency Dashboard
              </Link>
            </div>

            {/* 1-Line Self-Host Strip */}
            <div className="mt-9 rounded-xl border border-[#E5E0D8] bg-[#F2EFE9]/80 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#57534E] uppercase">
                  <Terminal className="h-3.5 w-3.5 text-[#14532D]" />
                  1-Minute Self-Host (SQLite or PostgreSQL)
                </span>
                <span className="font-mono text-[10px] text-[#78716C]">
                  Docker · Node 22
                </span>
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-xs text-[#141413]">
                <code>docker compose up -d # live at http://localhost:3105</code>
              </pre>
            </div>

            {/* Trust Micro-Metrics */}
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-[#E5E0D8] pt-6">
              <div>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#141413]">
                  $0
                </p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  Per-seat tax self-hosted
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#141413]">
                  SHA-256
                </p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  Immutable acceptance seal
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#141413]">
                  100%
                </p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  Integer-cent precision
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <LandingMiniProposal />
          </div>
        </div>
      </section>

      {/* Architectural Engineering Pillars */}
      <section
        id="architecture"
        className="border-y border-[#E5E0D8] bg-white py-20"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs tracking-[0.16em] text-[#14532D] uppercase">
              01 / CRAFTED FOR DEAL VELOCITY
            </p>
            <h2 className="mt-3 font-editorial text-4xl font-normal tracking-tight text-[#141413]">
              Everything between “send the proposal” and “deposit cleared.”
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#14532D]/10 text-[#14532D]">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#141413]">
                Tamper-Proof Pricing
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Clients toggle optional add-ons and bounded quantities live. The
                server recomputes every total and deposit strictly in integer
                cents—zero float drift, zero client tampering.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#14532D]/10 text-[#14532D]">
                <FileSignature className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#141413]">
                Cryptographic E-Sign
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Drawn HTML5 canvas or calligraphic typed signature. Acceptance
                seals a canonical SHA-256 receipt with IP, timestamp, and locked
                line items—blocking any post-sign mutation.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#14532D]/10 text-[#14532D]">
                <CreditCard className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#141413]">
                Stripe Deposit Flow
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Collect 50% (or any custom %) immediately after signing via real
                Stripe Checkout + HMAC-verified idempotent webhooks, or run the
                built-in local simulator with zero keys.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F6] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#14532D]/10 text-[#14532D]">
                <Server className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#141413]">
                Zero-Config Self-Host
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Boots instantaneously on embedded WAL SQLite with seeded agency
                templates, or connect PostgreSQL with the bundled production
                schema and Dockerfile.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Comparison vs Qwilr & PandaDoc */}
      <section id="comparison" className="mx-auto max-w-6xl px-6 py-20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-xs tracking-[0.16em] text-[#14532D] uppercase">
              02 / HONEST COMPARISON
            </p>
            <h2 className="mt-3 font-editorial text-4xl font-normal tracking-tight text-[#141413]">
              Why agencies leave Qwilr &amp; PandaDoc.
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#57534E]">
            Per-seat proposal pricing penalizes growing studios. Cosine charges
            zero per-seat tax when self-hosted and one flat workspace fee on
            Cloud Pro.
          </p>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-[#DDD6CA] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E0D8] bg-[#F2EFE9] font-mono text-xs tracking-wider text-[#57534E] uppercase">
                  <th className="px-6 py-4">Capability</th>
                  <th className="bg-[#14532D] px-6 py-4 text-[#FAF9F6]">
                    Cosine (Open Source)
                  </th>
                  <th className="px-6 py-4">Qwilr</th>
                  <th className="px-6 py-4">PandaDoc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-6 py-4 font-medium text-[#141413]">
                      {row.feature}
                    </td>
                    <td className="bg-[#ECFDF5]/60 px-6 py-4 font-semibold text-[#14532D]">
                      {row.cosine}
                    </td>
                    <td className="px-6 py-4 text-[#57534E]">{row.qwilr}</td>
                    <td className="px-6 py-4 text-[#57534E]">{row.pandadoc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Open-Core Pricing */}
      <section
        id="pricing"
        className="border-t border-[#E5E0D8] bg-white py-20"
      >
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-center">
            <p className="font-mono text-xs tracking-[0.16em] text-[#14532D] uppercase">
              03 / OPEN-CORE PRICING
            </p>
            <h2 className="mt-3 font-editorial text-4xl font-normal tracking-tight text-[#141413]">
              Self-host forever, or let us run your studio cloud.
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-2">
            {/* Self-Hosted AGPL-3.0 */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#DDD6CA] bg-[#FAF9F6] p-8">
              <div>
                <span className="font-mono text-xs font-semibold tracking-wider text-[#57534E] uppercase">
                  COMMUNITY · AGPL-3.0
                </span>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-5xl font-bold tabular-nums text-[#141413]">
                    $0
                  </span>
                  <span className="text-sm text-[#57534E]">
                    / forever · unlimited seats
                  </span>
                </div>
                <p className="mt-3 text-sm text-[#57534E]">
                  Deploy on your own VPS, Railway, Fly.io, or Docker host with
                  SQLite or PostgreSQL.
                </p>

                <ul className="mt-6 space-y-3 text-sm text-[#141413]">
                  {[
                    "Unlimited interactive web proposals & block editor",
                    "Selectable add-ons, bounded quantities & tax/deposit math",
                    "Drawn & typed e-signatures with SHA-256 receipts",
                    "Stripe deposit checkout + HMAC webhook verification",
                    "Live client view telemetry & printable receipts",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Link
                  href="/dashboard"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#141413] bg-white px-5 py-3 text-sm font-semibold text-[#141413] transition hover:bg-[#141413] hover:text-[#FAF9F6]"
                >
                  Launch Local Studio
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Cloud Pro */}
            <div className="flex flex-col justify-between rounded-2xl border-2 border-[#14532D] bg-[#113A28] p-8 text-[#FAF9F6] shadow-lg">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tracking-wider text-[#A7CEB8] uppercase">
                    COSINE CLOUD PRO · FLAT WORKSPACE
                  </span>
                  <span className="rounded-full bg-[#FAF9F6]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#E6F2EC]">
                    NO PER-SEAT TAX
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-5xl font-bold tabular-nums">
                    $29
                  </span>
                  <span className="text-sm text-[#C7DDD1]">
                    / month · entire agency
                  </span>
                </div>
                <p className="mt-3 text-sm text-[#C7DDD1]">
                  Managed hosting + commercial `ee/` capabilities built for
                  high-volume design &amp; engineering studios.
                </p>

                <ul className="mt-6 space-y-3 text-sm text-[#FAF9F6]">
                  {[
                    "Everything in Community, managed with automated backups",
                    "Remove \"Built with Cosine\" client footer badge",
                    "Custom proposal domains (proposals.yourstudio.com)",
                    "CRM sync webhooks (HubSpot, Attio, Pipedrive)",
                    "Branded Audit Certificate PDF exports & priority support",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#86EFAC]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Link
                  href="/p/demo"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FAF9F6] px-5 py-3 text-sm font-semibold text-[#113A28] transition hover:bg-[#E6F2EC]"
                >
                  Experience a Client Proposal
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5E0D8] bg-[#FAF9F6] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-[#57534E] sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#141413]">Cosine</span>
            <span>·</span>
            <span>Open-Source Proposal &amp; Deposit Engine (AGPL-3.0)</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/p/demo" className="hover:text-[#141413]">
              Demo Proposal
            </Link>
            <Link
              href="/p/solstice-commerce-replatform/receipt"
              className="hover:text-[#141413]"
            >
              Sample Signed Receipt
            </Link>
            <Link href="/dashboard" className="hover:text-[#141413]">
              Agency Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
