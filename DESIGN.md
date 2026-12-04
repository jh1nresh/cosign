# Cosign Design System & UI Craft Rules (`DESIGN.md`)

Durable visual direction and interaction standards for Cosign. Mechanically enforceable rules below are verified automatically by `tests/repo-invariants.test.ts`.

## Surfaces & Palette

- **Landing & Proposal Studio Backdrop (Warm Charcoal):** `#161513` base, `#1C1A18` card, `#262421` raised, `#EFE9DE` ivory ink, `#AAA398` secondary, `#8A847A` muted, `rgba(239,233,222,0.08)` hairlines.
- **Physical Proposal & Receipt Sheet (Warm Paper):** `#F7F4EE` header/ledger paper, `#FDFBF7` ivory sheet, `#EFE9DF` raised, `#1F1B16` espresso ink, `#5E554A` secondary, `#7B7266` muted.
- **Agency Studio & Editor (Graphite Dark):** `#0F0F10` 248px sidebar, `#141415` main canvas, `#19191B` card, `#232325` raised, `#EDEDED` primary ink.
- **Accent (Brushed Brass):** `#C9A66B` on dark surfaces, `#8C6A2E` on paper surfaces. Brand mark (`CosignLogo`) uses flat geometric SVG arcs with zero gradients or filters.

## Typography

- Display headings: `Newsreader` (`.font-editorial`, normal weight, tight tracking).
- UI & prose: `Instrument Sans`.
- Ledger figures, slugs, hashes, timestamps: `JetBrains Mono` with `.tabular-nums` (`font-variant-numeric: tabular-nums`) everywhere numbers render.

## Five-Gate Polish Invariants

1. **Data resilience (`break-ui`):** Every flex/grid text container uses `min-w-0` paired with `truncate` (table cells, breadcrumbs, view feeds) or `break-words` (headings, descriptions, signer info). Currency totals use `whitespace-nowrap tabular-nums`; `PipelineChart` formats `$1M+` ticks cleanly (`$120M`) and guards against `0` data.
2. **Layout stability (`fix-layout-shift`):** Hero and signature `<img>` elements declare explicit `width` and `height`. `SignaturePad` maintains identical fixed height (`104px` compact / `136px` standard) across `Draw` and `Type` modes so toggling tabs causes zero vertical shift.
3. **Mobile feel (`mobile-native`):** Full-height shells use `min-h-[100dvh]` (never `min-h-screen`), bottom footers and modals apply `env(safe-area-inset-bottom)`, all mobile inputs use `text-[16px] sm:text-[14px]` to prevent iOS Safari focus zoom, HTML5 signature `<canvas>` enforces `touch-action: none` (`touch-none select-none`), and hover states are gated behind `@custom-variant hover-fine (@media (hover: hover) and (pointer: fine))`.
4. **Motion (`review-animations`):** Single custom curve `cubic-bezier(0.22, 1, 0.36, 1)`, UI transitions strictly `150ms` on explicit properties (zero `transition-all`), and `@media (prefers-reduced-motion: reduce)` disables transform movement and smooth scroll.
5. **Craft details (`emil-design-eng`):** Tactile `active:scale-[0.98]` press feedback on buttons, crisp `focus-visible:ring-2` focus rings (`#C9A66B/60` dark, `#8C6A2E/45` paper), consistent `16px` Lucide icons at `strokeWidth={1.5}`, and `Escape` dismissal on modals.
