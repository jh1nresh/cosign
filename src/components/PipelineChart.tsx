"use client";

import React, { useMemo, useState } from "react";
import { formatWholeDollars } from "@/lib/accents";

interface PipelineChartProps {
  currentPipelineCents: number;
  currentDepositsCents: number;
}

function formatAxisTick(cents: number): string {
  if (cents <= 0) return "$0";
  const dollars = Math.round(cents / 100);
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(dollars >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  return `$${Math.round(dollars / 1_000)}k`;
}

export function PipelineChart({ currentPipelineCents, currentDepositsCents }: PipelineChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data = useMemo(
    () => [
      { month: "Jul", pipelineCents: 4_850_000, depositsCents: 1_120_000 },
      { month: "Aug", pipelineCents: 5_600_000, depositsCents: 1_380_000 },
      { month: "Sep", pipelineCents: 6_250_000, depositsCents: 1_640_000 },
      { month: "Oct", pipelineCents: 5_900_000, depositsCents: 1_490_000 },
      { month: "Nov", pipelineCents: 7_450_000, depositsCents: 1_920_000 },
      {
        month: "Dec",
        pipelineCents: Math.max(currentPipelineCents, 6_400_000),
        depositsCents: Math.max(currentDepositsCents, 1_542_600),
        isCurrent: true,
      },
    ],
    [currentPipelineCents, currentDepositsCents]
  );

  const maxVal = useMemo(() => {
    const peak = Math.max(2_000_000, ...data.map((d) => Math.max(d.pipelineCents, d.depositsCents)));
    const step = peak > 50_000_000 ? 20_000_000 : 2_000_000;
    return Math.ceil((peak * 1.12) / step) * step;
  }, [data]);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxVal * r));
  const width = 680, height = 280, padLeft = 58, padRight = 16, padTop = 16, padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / data.length;
  const barW = 24, barGap = 6;
  const active = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="flex h-full min-w-0 flex-col justify-between rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-[#EDEDED]">Pipeline and deposits</h2>
          <p className="mt-1 break-words font-mono text-[12px] tabular-nums text-[#85858B]">
            {active.month} 2026 · <span className="text-[#EDEDED]">{formatWholeDollars(active.pipelineCents)}</span> issued ·{" "}
            <span className="text-[#C9A66B]">{formatWholeDollars(active.depositsCents)}</span> deposits collected
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-5 text-[12px] text-[#A1A1A6]">
          <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-[2px] bg-[#36363B]" />Proposals issued</span>
          <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-[2px] bg-[#C9A66B]" />Deposits collected</span>
        </div>
      </div>

      <div className="mt-4 w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-[280px] w-full overflow-visible" role="img" aria-label="Monthly proposal pipeline and collected deposits chart">
          {ticks.map((tick) => {
            const y = padTop + plotH - (tick / maxVal) * plotH;
            return (
              <g key={tick}>
                <line x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="rgba(237, 237, 237, 0.07)" strokeWidth={1} />
                <text x={padLeft - 10} y={y + 4} textAnchor="end" fill="#85858B" fontSize={11} fontFamily="var(--font-mono)">
                  {formatAxisTick(tick)}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const cx = padLeft + groupW * idx + groupW / 2;
            const pH = Math.max(2, (d.pipelineCents / maxVal) * plotH);
            const dH = Math.max(2, (d.depositsCents / maxVal) * plotH);
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={d.month}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
                style={{ opacity: hoveredIdx !== null && !isHovered ? 0.45 : 1, transition: "opacity 150ms cubic-bezier(0.22, 1, 0.36, 1)" }}
              >
                <rect x={padLeft + groupW * idx} y={padTop} width={groupW} height={plotH + padBottom} fill="transparent" />
                {isHovered && <rect x={padLeft + groupW * idx + 6} y={padTop} width={groupW - 12} height={plotH} rx={6} fill="rgba(237, 237, 237, 0.03)" />}
                <rect x={cx - barW - barGap / 2} y={padTop + plotH - pH} width={barW} height={pH} rx={4} fill={d.isCurrent ? "#4A4A52" : "#2D2D32"} />
                <rect x={cx + barGap / 2} y={padTop + plotH - dH} width={barW} height={dH} rx={4} fill={d.isCurrent || isHovered ? "#C9A66B" : "#7F6A47"} />
                <text x={cx} y={height - 8} textAnchor="middle" fill={d.isCurrent || isHovered ? "#EDEDED" : "#85858B"} fontSize={12} fontFamily="var(--font-mono)">
                  {d.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
