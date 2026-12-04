"use client";

import React from "react";
import Link from "next/link";
import { CosignLogo } from "./CosignLogo";

export const STUDIO_INPUT =
  "mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[16px] text-[#EDEDED] placeholder:text-[#85858B] transition-colors duration-150 focus:border-[#C9A66B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/30 disabled:opacity-50 sm:text-[14px]";

export const STUDIO_INPUT_SM =
  "mt-2 h-9 w-full rounded-[6px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 text-[16px] text-[#EDEDED] placeholder:text-[#85858B] transition-colors duration-150 focus:border-[#C9A66B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/30 disabled:opacity-50 sm:text-[13px]";

export const STUDIO_NAV_LINK =
  "flex h-9 w-full items-center gap-2 rounded-[8px] px-3 text-[14px] font-normal text-[#A1A1A6] transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover-fine:hover:bg-[#19191B] hover-fine:hover:text-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/50";

interface StudioShellProps {
  badge: string;
  sidebarBody: React.ReactNode;
  sidebarFooter: React.ReactNode;
  children: React.ReactNode;
}

/** Shared 248px Graphite Dark sidebar frame used by DashboardClient and EditorClient. */
export function StudioShell({ badge, sidebarBody, sidebarFooter, children }: StudioShellProps) {
  return (
    <div className="flex min-h-[100dvh] bg-[#141415] text-[#EDEDED]">
      <aside className="hidden w-[248px] shrink-0 flex-col justify-between border-r border-[#EDEDED]/[0.08] bg-[#0F0F10] lg:flex">
        <div className="p-4">
          <div className="flex h-10 items-center justify-between px-2">
            <Link href="/" className="inline-flex items-center gap-3 rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]/60">
              <CosignLogo size={28} tone="dark" framed className="shrink-0" />
              <span className="text-[16px] leading-none font-medium tracking-[-0.01em] text-[#EDEDED]">Cosign</span>
            </Link>
            <span className="font-mono text-[12px] text-[#85858B]">{badge}</span>
          </div>
          {sidebarBody}
        </div>
        <div className="border-t border-[#EDEDED]/[0.08] p-4">{sidebarFooter}</div>
      </aside>
      <div className="min-w-0 flex-1 pb-[max(2rem,env(safe-area-inset-bottom))]">{children}</div>
    </div>
  );
}
