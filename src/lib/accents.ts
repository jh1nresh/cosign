import { CoverAccent, ProposalStatus } from "./types";

export interface AccentTheme {
  label: string;
  heroBg: string;
  heroText: string;
  heroMuted: string;
  badgeBg: string;
  badgeText: string;
  swatchHex: string;
  buttonBg: string;
  buttonHover: string;
}

export const ACCENT_THEMES: Record<CoverAccent, AccentTheme> = {
  veridian: {
    label: "Veridian",
    heroBg: "bg-[#113A28]",
    heroText: "text-[#FAF9F6]",
    heroMuted: "text-[#C7DDD1]",
    badgeBg: "bg-[#FAF9F6]/12",
    badgeText: "text-[#E6F2EC]",
    swatchHex: "#113A28",
    buttonBg: "bg-[#14532D]",
    buttonHover: "hover:bg-[#0F3F22]",
  },
  obsidian: {
    label: "Obsidian",
    heroBg: "bg-[#141413]",
    heroText: "text-[#FAF9F6]",
    heroMuted: "text-[#B8B4AC]",
    badgeBg: "bg-[#FAF9F6]/10",
    badgeText: "text-[#E7E5E4]",
    swatchHex: "#141413",
    buttonBg: "bg-[#141413]",
    buttonHover: "hover:bg-[#292524]",
  },
  terracotta: {
    label: "Terracotta",
    heroBg: "bg-[#7C2D12]",
    heroText: "text-[#FAF9F6]",
    heroMuted: "text-[#F3D5C8]",
    badgeBg: "bg-[#FAF9F6]/12",
    badgeText: "text-[#FFF1EB]",
    swatchHex: "#7C2D12",
    buttonBg: "bg-[#9A3412]",
    buttonHover: "hover:bg-[#7C2D12]",
  },
  cobalt: {
    label: "Cobalt",
    heroBg: "bg-[#172554]",
    heroText: "text-[#FAF9F6]",
    heroMuted: "text-[#C7D2FE]",
    badgeBg: "bg-[#FAF9F6]/12",
    badgeText: "text-[#E0E7FF]",
    swatchHex: "#172554",
    buttonBg: "bg-[#1E3A8A]",
    buttonHover: "hover:bg-[#172554]",
  },
  espresso: {
    label: "Espresso",
    heroBg: "bg-[#3B261A]",
    heroText: "text-[#FAF9F6]",
    heroMuted: "text-[#DECAC0]",
    badgeBg: "bg-[#FAF9F6]/12",
    badgeText: "text-[#F5EAE4]",
    swatchHex: "#3B261A",
    buttonBg: "bg-[#4A2F20]",
    buttonHover: "hover:bg-[#3B261A]",
  },
};

export const STATUS_STYLES: Record<
  ProposalStatus,
  { label: string; badge: string; dot: string }
> = {
  draft: {
    label: "Draft",
    badge: "bg-[#F2EFE9] text-[#57534E] border-[#E5E0D8]",
    dot: "bg-[#A8A29E]",
  },
  sent: {
    label: "Sent",
    badge: "bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]",
    dot: "bg-[#4F46E5]",
  },
  viewed: {
    label: "Viewed",
    badge: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
    dot: "bg-[#D97706]",
  },
  signed: {
    label: "Signed",
    badge: "bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]",
    dot: "bg-[#16A34A]",
  },
  paid: {
    label: "Deposit Paid",
    badge: "bg-[#14532D] text-[#FAF9F6] border-[#14532D]",
    dot: "bg-[#86EFAC]",
  },
};
