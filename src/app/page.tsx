import Link from "next/link";
import { ArrowRight, Check, CreditCard, FileSignature, Lock, Server, Terminal } from "lucide-react";
import { LandingMiniProposal } from "@/components/LandingMiniProposal";
import { CosignLogo } from "@/components/CosignLogo";

const COMPARISON_ROWS = [
  { feature: "Interactive web proposals and selectable add-ons", cosign: "Included", qwilr: "$35–$59 / seat / mo", pandadoc: "$49 / seat / mo" },
  { feature: "Integer-cent server pricing verification", cosign: "Built in", qwilr: "Client-side only", pandadoc: "Basic tables" },
  { feature: "E-signature with canonical SHA-256 receipt lock", cosign: "Included", qwilr: "Included", pandadoc: "Included" },
  { feature: "Stripe deposit checkout on acceptance", cosign: "0% platform fee", qwilr: "Business tier ($59/seat)", pandadoc: "Business tier ($49/seat)" },
  { feature: "Self-host with Docker, SQLite, or PostgreSQL", cosign: "AGPL-3.0 open source", qwilr: "Closed SaaS", pandadoc: "Closed SaaS" },
  { feature: "5-person studio annual cost", cosign: "$0 self-hosted · $348 Cloud Pro", qwilr: "$2,100–$3,540 / yr", pandadoc: "$2,940 / yr" },
];

const WORKFLOW_PILLARS = [
  { icon: Lock, title: "Tamper-proof integer-cent pricing", body: "Clients toggle optional scope and adjust bounded quantities live. The server recomputes every subtotal, tax rate, and deposit in integer cents with BigInt half-up rounding." },
  { icon: FileSignature, title: "Cryptographic e-signature receipts", body: "Capture drawn canvas ink or typed acceptance. Signing seals a canonical SHA-256 JSON payload with IP, timestamp, and locked line items, preventing post-sign edits." },
  { icon: CreditCard, title: "Stripe deposit on signing", body: "Collect 50% or any custom deposit percentage right after signature through Stripe Checkout and HMAC-verified idempotent webhooks, or run the built-in local simulator." },
  { icon: Server, title: "Zero-config studio self-hosting", body: "Starts immediately on embedded WAL SQLite with seeded agency proposals, or connects to PostgreSQL using the included production schema and Docker configuration." },
];

const TIERS = [
  {
    name: "Community · AGPL-3.0",
    price: "$0",
    unit: "forever, unlimited seats",
    desc: "Deploy on your own VPS, Railway, Fly.io, or Docker host with SQLite or PostgreSQL.",
    features: [
      "Unlimited interactive web proposals and block editor",
      "Selectable add-ons, bounded quantities, and integer-cent math",
      "Drawn and typed e-signatures with SHA-256 receipts",
      "Stripe deposit checkout and HMAC webhook verification",
      "Client view telemetry and printable audit receipts",
    ],
    cta: "Open local studio",
    href: "/dashboard",
    highlight: false,
  },
  {
    name: "Cosign Cloud Pro",
    tag: "Flat workspace fee",
    price: "$29",
    unit: "per month, entire agency",
    desc: "Managed hosting and commercial workspace controls for high-volume design and engineering studios.",
    features: [
      "Everything in Community with automated daily backups",
      "Remove the Built with Cosign footer from client links",
      "Custom proposal domains such as proposals.yourstudio.com",
      "CRM sync webhooks for HubSpot, Attio, and Pipedrive",
      "Branded audit certificate PDF exports and priority support",
    ],
    cta: "Experience a client proposal",
    href: "/p/demo",
    highlight: true,
  },
];

function SectionHeading({ num, label, title }: { num: string; label: string; title: string }) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="font-mono text-[12px] tracking-[0.01em] text-[#C9A66B]">{num}</span>
        <span className="h-px w-8 bg-[#C9A66B]/50" />
        <span className="text-[12px] tracking-[0.01em] text-[#8A847A]">{label}</span>
      </div>
      <h2 className="mt-4 font-editorial text-[32px] leading-[1.12] font-normal tracking-[-0.02em] text-[#EFE9DE] sm:text-[40px]">
        {title}
      </h2>
    </div>
  );
}

const FOCUS_DARK = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/60";

export default function HomePage() {
  return (
    <div className="min-h-[100dvh] bg-[#161513] text-[#EFE9DE]">
      <header className="sticky top-0 z-30 border-b border-[#EFE9DE]/[0.08] bg-[#161513]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/" className={`inline-flex shrink-0 items-center gap-3 rounded-[6px] ${FOCUS_DARK}`}>
            <CosignLogo size={28} tone="dark" framed className="shrink-0" />
            <span className="text-[16px] leading-none font-medium tracking-[-0.01em] text-[#EFE9DE]">Cosign</span>
          </Link>

          <nav className="hidden items-center gap-8 text-[14px] font-normal text-[#AAA398] md:flex">
            {(["Workflow", "Comparison", "Pricing"] as const).map((label) => (
              <a
                key={label}
                href={`#${label.toLowerCase()}`}
                className={`rounded-[4px] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:text-[#EFE9DE] ${FOCUS_DARK}`}
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-4 sm:gap-5">
            <Link
              href="/dashboard"
              className={`whitespace-nowrap rounded-[4px] text-[14px] font-normal text-[#AAA398] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:text-[#EFE9DE] ${FOCUS_DARK}`}
            >
              Agency Studio
            </Link>
            <Link
              href="/p/demo"
              className={`inline-flex h-[34px] shrink-0 items-center justify-center rounded-[8px] bg-[#EFE9DE] px-4 text-[13px] font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#E4DDD0] active:scale-[0.98] ${FOCUS_DARK}`}
            >
              Live Demo
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Bleed Architectural Scene Hero + Rising Ivory Paper Proposal */}
      <section className="relative overflow-hidden bg-[#161513]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] sm:h-[600px] lg:left-auto lg:right-0 lg:w-[75%] lg:max-w-[1140px]">
          <picture>
            <source srcSet="/images/hero-scene.webp" type="image/webp" />
            <img
              src="/images/hero-scene.jpg"
              alt="Ivory cotton-rag proposal sheet with signature rule, matte-black and brushed-brass fountain pen, and solid brass contract seal on a dark basalt desk"
              width={1376}
              height={768}
              fetchPriority="high"
              className="h-full w-full object-cover object-[68%_50%] opacity-95"
            />
          </picture>
          <div className="absolute inset-0 bg-[#161513]/65 lg:bg-transparent" />
          <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, #161513 0%, rgba(22,21,19,0.94) 16%, rgba(22,21,19,0.48) 32%, rgba(22,21,19,0.04) 48%, rgba(22,21,19,0) 94%, rgba(22,21,19,0.45) 100%)" }} />
          <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, #161513 0%, rgba(22,21,19,0.38) 12%, rgba(22,21,19,0) 26%, rgba(22,21,19,0) 64%, rgba(22,21,19,0.76) 86%, #161513 100%)" }} />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 pt-14 pb-20 sm:pt-20 sm:pb-24">
          <div className="max-w-[600px]">
            <h1 className="animate-fade-rise font-editorial text-[40px] leading-[1.04] font-normal tracking-[-0.03em] text-[#EFE9DE] sm:text-[56px] lg:text-[64px]">
              Proposals built like architecture, signed and funded in one link
            </h1>
            <p className="animate-fade-rise-delay-1 mt-5 max-w-[34rem] text-[18px] leading-[28px] font-normal text-[#AAA398]">
              Interactive web proposals with selectable scope, SHA-256 e-signatures, and Stripe deposits for design studios and agencies
            </p>
            <div className="animate-fade-rise-delay-2 mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/p/demo"
                className={`inline-flex h-11 items-center gap-2 rounded-[8px] bg-[#EFE9DE] px-5 text-[14px] font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#E4DDD0] active:scale-[0.98] ${FOCUS_DARK}`}
              >
                Explore live proposal
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/dashboard"
                className={`inline-flex h-11 items-center gap-2 rounded-[8px] border border-[#EFE9DE]/[0.12] bg-[#262421] px-5 text-[14px] font-medium text-[#EFE9DE] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#2F2C28] active:scale-[0.98] ${FOCUS_DARK}`}
              >
                Open agency studio
              </Link>
            </div>
          </div>

          <div className="animate-fade-rise-delay-3 mt-12 sm:mt-14">
            <LandingMiniProposal />
          </div>
        </div>
      </section>

      {/* 01 · Workflow */}
      <section id="workflow" className="border-t border-[#EFE9DE]/[0.08] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <SectionHeading num="01" label="Workflow" title="Everything between sending scope and clearing the deposit" />
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_PILLARS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-[12px] border border-[#EFE9DE]/[0.08] bg-[#1C1A18] p-6">
                <Icon className="h-4 w-4 text-[#8A847A]" strokeWidth={1.5} />
                <h3 className="mt-4 text-[15px] leading-6 font-medium text-[#EFE9DE]">{title}</h3>
                <p className="mt-2 text-[14px] leading-6 text-[#AAA398]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 · Comparison */}
      <section id="comparison" className="border-t border-[#EFE9DE]/[0.08] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading num="02" label="Comparison" title="Built for studios leaving per-seat proposal software" />
            <p className="max-w-md text-[14px] leading-6 text-[#AAA398]">
              Per-seat proposal pricing penalizes growing teams. Cosign charges zero per-seat tax when self-hosted and one flat workspace rate on Cloud Pro.
            </p>
          </div>
          <div className="mt-10 overflow-hidden rounded-[12px] border border-[#EFE9DE]/[0.08] bg-[#1C1A18]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[#EFE9DE]/[0.08] text-[12px] font-medium text-[#8A847A]">
                    <th className="px-6 py-4 font-medium">Capability</th>
                    <th className="border-t border-[#C9A66B] bg-[#262421] px-6 py-4 font-medium text-[#EFE9DE]">Cosign</th>
                    <th className="px-6 py-4 font-medium">Qwilr</th>
                    <th className="px-6 py-4 font-medium">PandaDoc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DE]/[0.06]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <td className="px-6 py-4 text-[#EFE9DE]">{row.feature}</td>
                      <td className="bg-[#262421] px-6 py-4 font-medium tabular-nums text-[#C9A66B]">{row.cosign}</td>
                      <td className="px-6 py-4 tabular-nums text-[#AAA398]">{row.qwilr}</td>
                      <td className="px-6 py-4 tabular-nums text-[#AAA398]">{row.pandadoc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 03 · Pricing & Self-Host */}
      <section id="pricing" className="border-t border-[#EFE9DE]/[0.08] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <SectionHeading num="03" label="Pricing" title="Self-host forever or run on managed studio cloud" />
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`flex flex-col justify-between rounded-[16px] border bg-[#1C1A18] p-8 ${
                  tier.highlight ? "border-[#C9A66B]/35" : "border-[#EFE9DE]/[0.08]"
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <p className={`text-[13px] font-medium ${tier.highlight ? "text-[#C9A66B]" : "text-[#8A847A]"}`}>{tier.name}</p>
                    {tier.tag && <span className="font-mono text-[12px] text-[#8A847A]">{tier.tag}</span>}
                  </div>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono text-[40px] leading-none font-medium tabular-nums text-[#EFE9DE]">{tier.price}</span>
                    <span className="text-[14px] text-[#8A847A]">{tier.unit}</span>
                  </div>
                  <p className="mt-4 text-[14px] leading-6 text-[#AAA398]">{tier.desc}</p>
                  <ul className="mt-6 space-y-3 border-t border-[#EFE9DE]/[0.08] pt-6 text-[14px] text-[#EFE9DE]">
                    {tier.features.map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <Check className={`mt-1 h-4 w-4 shrink-0 ${tier.highlight ? "text-[#C9A66B]" : "text-[#8A847A]"}`} strokeWidth={1.5} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-8">
                  <Link
                    href={tier.href}
                    className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] px-5 text-[14px] font-medium transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${FOCUS_DARK} ${
                      tier.highlight
                        ? "bg-[#EFE9DE] text-[#161513] hover-fine:hover:bg-[#E4DDD0]"
                        : "border border-[#EFE9DE]/[0.12] bg-[#262421] text-[#EFE9DE] hover-fine:hover:bg-[#2F2C28]"
                    }`}
                  >
                    {tier.cta}
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col justify-between gap-4 rounded-[12px] border border-[#EFE9DE]/[0.08] bg-[#12110F] p-6 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-[#8A847A]" strokeWidth={1.5} />
              <div>
                <p className="text-[14px] font-medium text-[#EFE9DE]">Self-host with Docker in one command</p>
                <p className="mt-1 text-[13px] text-[#8A847A]">Boots with embedded WAL SQLite or optional PostgreSQL on port 3105</p>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-[8px] border border-[#EFE9DE]/[0.08] bg-[#1C1A18] px-4 py-3 font-mono text-[13px] text-[#EFE9DE]">
              <code>docker compose up -d</code>
            </pre>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#EFE9DE]/[0.08] pt-12 pb-[max(3rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 text-[13px] text-[#8A847A] sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 font-medium text-[#EFE9DE]">
              <CosignLogo size={16} tone="dark" className="shrink-0" />
              Cosign
            </span>
            <span className="text-[#EFE9DE]/20">/</span>
            <span>Open-source proposals, e-signatures, and deposits</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/p/demo" className={`rounded-[4px] transition-colors duration-150 hover-fine:hover:text-[#EFE9DE] ${FOCUS_DARK}`}>Demo proposal</Link>
            <Link href="/p/solstice-commerce-replatform/receipt" className={`rounded-[4px] transition-colors duration-150 hover-fine:hover:text-[#EFE9DE] ${FOCUS_DARK}`}>Signed receipt</Link>
            <Link href="/dashboard" className={`rounded-[4px] transition-colors duration-150 hover-fine:hover:text-[#EFE9DE] ${FOCUS_DARK}`}>Agency studio</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
