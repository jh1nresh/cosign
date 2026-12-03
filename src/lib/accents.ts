import { CoverAccent, ProposalStatus } from "./types";

export interface AccentTheme {
  label: string;
  ruleColor: string;
  accentText: string;
  swatchHex: string;
  buttonBg: string;
  buttonHover: string;
}

export const ACCENT_THEMES: Record<CoverAccent, AccentTheme> = {
  veridian: {
    label: "Brass",
    ruleColor: "#C9A66B",
    accentText: "text-[#8C6A2E]",
    swatchHex: "#C9A66B",
    buttonBg: "bg-[#1F1B16]",
    buttonHover: "hover:bg-[#322C24]",
  },
  obsidian: {
    label: "Charcoal",
    ruleColor: "#1F1B16",
    accentText: "text-[#1F1B16]",
    swatchHex: "#1F1B16",
    buttonBg: "bg-[#1F1B16]",
    buttonHover: "hover:bg-[#322C24]",
  },
  terracotta: {
    label: "Sienna",
    ruleColor: "#9A5B3A",
    accentText: "text-[#8A4E2F]",
    swatchHex: "#9A5B3A",
    buttonBg: "bg-[#1F1B16]",
    buttonHover: "hover:bg-[#322C24]",
  },
  cobalt: {
    label: "Slate",
    ruleColor: "#475569",
    accentText: "text-[#334155]",
    swatchHex: "#475569",
    buttonBg: "bg-[#1F1B16]",
    buttonHover: "hover:bg-[#322C24]",
  },
  espresso: {
    label: "Umber",
    ruleColor: "#6B4E3D",
    accentText: "text-[#5C4030]",
    swatchHex: "#6B4E3D",
    buttonBg: "bg-[#1F1B16]",
    buttonHover: "hover:bg-[#322C24]",
  },
};

export const STATUS_STYLES: Record<
  ProposalStatus,
  {
    label: string;
    dotDark: string;
    textDark: string;
    dotPaper: string;
    textPaper: string;
  }
> = {
  draft: {
    label: "Draft",
    dotDark: "bg-[#85858B]",
    textDark: "text-[#A1A1A6]",
    dotPaper: "bg-[#7B7266]",
    textPaper: "text-[#5E554A]",
  },
  sent: {
    label: "Sent",
    dotDark: "bg-[#A1A1A6]",
    textDark: "text-[#EDEDED]",
    dotPaper: "bg-[#5E554A]",
    textPaper: "text-[#1F1B16]",
  },
  viewed: {
    label: "Viewed",
    dotDark: "bg-[#C9A66B]",
    textDark: "text-[#C9A66B]",
    dotPaper: "bg-[#8C6A2E]",
    textPaper: "text-[#8C6A2E]",
  },
  signed: {
    label: "Signed",
    dotDark: "bg-[#4CC38A]",
    textDark: "text-[#4CC38A]",
    dotPaper: "bg-[#16A34A]",
    textPaper: "text-[#15803D]",
  },
  paid: {
    label: "Deposit paid",
    dotDark: "bg-[#4CC38A]",
    textDark: "text-[#4CC38A]",
    dotPaper: "bg-[#16A34A]",
    textPaper: "text-[#15803D]",
  },
};

/**
 * Formats integer cents as uniform whole currency units for dashboard summaries and charts
 * so figures never mix decimals and whole numbers on the same screen.
 */
export function formatWholeDollars(cents: number, currency = "USD"): string {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const negative = safeCents < 0;
  const roundedDollars = Math.round(Math.abs(safeCents) / 100);
  const symbol = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
  return `${negative ? "-" : ""}${symbol}${roundedDollars.toLocaleString("en-US")}`;
}

/**
 * Normalizes legacy uppercase section eyebrows (e.g. "01 / EXECUTIVE SUMMARY")
 * into quiet sentence case ("01 · Executive summary") without mutating stored data.
 */
export function formatArchitecturalEyebrow(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const normalized = trimmed.replace(/\s*\/\s*/g, " · ");
  const isAllCaps =
    normalized === normalized.toUpperCase() && /[A-Z]/.test(normalized);
  if (!isAllCaps) return normalized;

  return normalized
    .split(" · ")
    .map((segment) => {
      const lower = segment.toLowerCase();
      return lower.replace(/[a-z]/, (c) => c.toUpperCase());
    })
    .join(" · ");
}

/**
 * Removes trailing periods from single-sentence display headings.
 */
export function stripTrailingPeriod(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.endsWith(".")) return trimmed;
  // Keep period if multiple sentences exist
  if (trimmed.slice(0, -1).includes(". ")) return trimmed;
  return trimmed.slice(0, -1);
}
