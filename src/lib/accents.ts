import { CoverAccent, ProposalStatus } from "./types";

export interface AccentTheme {
  label: string;
  ruleColor: string;
  accentText: string;
  swatchHex: string;
  buttonBg: string;
  buttonHover: string;
}

const DARK_BTN = { buttonBg: "bg-[#1F1B16]", buttonHover: "hover-fine:hover:bg-[#322C24]" };

export const ACCENT_THEMES: Record<CoverAccent, AccentTheme> = {
  veridian: { label: "Brass", ruleColor: "#C9A66B", accentText: "text-[#8C6A2E]", swatchHex: "#C9A66B", ...DARK_BTN },
  obsidian: { label: "Charcoal", ruleColor: "#1F1B16", accentText: "text-[#1F1B16]", swatchHex: "#1F1B16", ...DARK_BTN },
  terracotta: { label: "Sienna", ruleColor: "#9A5B3A", accentText: "text-[#8A4E2F]", swatchHex: "#9A5B3A", ...DARK_BTN },
  cobalt: { label: "Slate", ruleColor: "#475569", accentText: "text-[#334155]", swatchHex: "#475569", ...DARK_BTN },
  espresso: { label: "Umber", ruleColor: "#6B4E3D", accentText: "text-[#5C4030]", swatchHex: "#6B4E3D", ...DARK_BTN },
};

export const STATUS_STYLES: Record<ProposalStatus, { label: string; dotDark: string; textDark: string; dotPaper: string; textPaper: string }> = {
  draft: { label: "Draft", dotDark: "bg-[#85858B]", textDark: "text-[#A1A1A6]", dotPaper: "bg-[#7B7266]", textPaper: "text-[#5E554A]" },
  sent: { label: "Sent", dotDark: "bg-[#A1A1A6]", textDark: "text-[#EDEDED]", dotPaper: "bg-[#5E554A]", textPaper: "text-[#1F1B16]" },
  viewed: { label: "Viewed", dotDark: "bg-[#C9A66B]", textDark: "text-[#C9A66B]", dotPaper: "bg-[#8C6A2E]", textPaper: "text-[#8C6A2E]" },
  signed: { label: "Signed", dotDark: "bg-[#4CC38A]", textDark: "text-[#4CC38A]", dotPaper: "bg-[#16A34A]", textPaper: "text-[#15803D]" },
  paid: { label: "Deposit paid", dotDark: "bg-[#4CC38A]", textDark: "text-[#4CC38A]", dotPaper: "bg-[#16A34A]", textPaper: "text-[#15803D]" },
};

export function formatWholeDollars(cents: number, currency = "USD"): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const symbol = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
  return `${safe < 0 ? "-" : ""}${symbol}${Math.round(Math.abs(safe) / 100).toLocaleString("en-US")}`;
}

export function formatArchitecturalEyebrow(raw: string): string {
  const normalized = raw.trim().replace(/\s*\/\s*/g, " · ");
  if (!normalized || !(normalized === normalized.toUpperCase() && /[A-Z]/.test(normalized))) return normalized;
  return normalized.split(" · ").map((s) => s.toLowerCase().replace(/[a-z]/, (c) => c.toUpperCase())).join(" · ");
}

export function stripTrailingPeriod(text: string): string {
  const trimmed = text.trim();
  return trimmed.endsWith(".") && !trimmed.slice(0, -1).includes(". ") ? trimmed.slice(0, -1) : trimmed;
}
