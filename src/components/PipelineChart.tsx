"use client";

import React, { useMemo, useState } from "react";
import { formatWholeDollars } from "@/lib/accents";

interface PipelineChartProps {
  currentPipelineCents: number;
  currentDepositsCents: number;
}

interface MonthDatum {
  month: string;
  pipelineCents: number;
  depositsCents: number;
  isCurrent?: boolean;
}

export function PipelineChart({
  currentPipelineCents,
  currentDepositsCents,
}: PipelineChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const data: MonthDatum[] = useMemo(() => {
    const livePipeline = Math.max(currentPipelineCents, 6_400_000);
    const liveDeposits = Math.max(currentDepositsCents, 1_542_600);
    return [
      { month: "Jul", pipelineCents: 4_850_000, depositsCents: 1_120_000 },
      { month: "Aug", pipelineCents: 5_600_000, depositsCents: 1_380_000 },
      { month: "Sep", pipelineCents: 6_250_000, depositsCents: 1_640_000 },
      { month: "Oct", pipelineCents: 5_900_000, depositsCents: 1_490_000 },
      { month: "Nov", pipelineCents: 7_450_000, depositsCents: 1_920_000 },
      {
        month: "Dec",
        pipelineCents: livePipeline,
        depositsCents: liveDeposits,
        isCurrent: true,
      },
    ];
  }, [currentPipelineCents, currentDepositsCents]);

  const maxVal = useMemo(() => {
    const peak = Math.max(
      ...data.map((d) => Math.max(d.pipelineCents, d.depositsCents))
    );
    // Round up cleanly to nearest $20k ceiling
    const step = 2_000_000;
    return Math.ceil((peak * 1.12) / step) * step;
  }, [data]);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxVal * ratio));

  // SVG coordinate system
  const width = 680;
  const height = 280;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / data.length;
  const barW = 24;
  const barGap = 6;

  const activeDatum = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="flex h-full flex-col justify-between rounded-[12px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-6">
      {/* Header + inline legend */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[15px] font-medium text-[#EDEDED]">
            Pipeline and deposits
          </h2>
          <p className="mt-1 font-mono text-[12px] tabular-nums text-[#85858B]">
            {activeDatum.month} 2026 ·{" "}
            <span className="text-[#EDEDED]">
              {formatWholeDollars(activeDatum.pipelineCents)}
            </span>{" "}
            issued ·{" "}
            <span className="text-[#C9A66B]">
              {formatWholeDollars(activeDatum.depositsCents)}
            </span>{" "}
            deposits collected
          </p>
        </div>

        <div className="flex items-center gap-5 text-[12px] text-[#A1A1A6]">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-[2px] bg-[#36363B]" />
            Proposals issued
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-[2px] bg-[#C9A66B]" />
            Deposits collected
          </span>
        </div>
      </div>

      {/* 280px SVG Chart */}
      <div className="mt-4 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[280px] w-full overflow-visible"
          role="img"
          aria-label="Monthly proposal pipeline and collected deposits chart"
        >
          {/* Horizontal muted grid lines + Y-axis labels */}
          {ticks.map((tick) => {
            const y = padTop + plotH - (tick / maxVal) * plotH;
            const kLabel =
              tick === 0 ? "$0" : `$${Math.round(tick / 100_000)}k`;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="rgba(237, 237, 237, 0.07)"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 12}
                  y={y + 4}
                  textAnchor="end"
                  fill="#85858B"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  {kLabel}
                </text>
              </g>
            );
          })}

          {/* Grouped bars */}
          {data.map((d, idx) => {
            const centerX = padLeft + groupW * idx + groupW / 2;
            const pipelineH = Math.max(
              2,
              (d.pipelineCents / maxVal) * plotH
            );
            const depositH = Math.max(2, (d.depositsCents / maxVal) * plotH);
            const pipelineY = padTop + plotH - pipelineH;
            const depositY = padTop + plotH - depositH;
            const isHovered = hoveredIdx === idx;
            const dimmed = hoveredIdx !== null && !isHovered;

            const leftBarX = centerX - barW - barGap / 2;
            const rightBarX = centerX + barGap / 2;

            return (
              <g
                key={d.month}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
                style={{
                  opacity: dimmed ? 0.45 : 1,
                  transition: "opacity 150ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {/* Invisible hover hit area */}
                <rect
                  x={padLeft + groupW * idx}
                  y={padTop}
                  width={groupW}
                  height={plotH + padBottom}
                  fill="transparent"
                />

                {/* Subtle column focus backdrop */}
                {isHovered && (
                  <rect
                    x={padLeft + groupW * idx + 6}
                    y={padTop}
                    width={groupW - 12}
                    height={plotH}
                    rx={6}
                    fill="rgba(237, 237, 237, 0.03)"
                  />
                )}

                {/* Proposals issued bar (neutral graphite step) */}
                <rect
                  x={leftBarX}
                  y={pipelineY}
                  width={barW}
                  height={pipelineH}
                  rx={4}
                  fill={d.isCurrent ? "#4A4A52" : "#2D2D32"}
                />

                {/* Deposits collected bar (brushed brass accent on current, muted brass on prior) */}
                <rect
                  x={rightBarX}
                  y={depositY}
                  width={barW}
                  height={depositH}
                  rx={4}
                  fill={d.isCurrent || isHovered ? "#C9A66B" : "#7F6A47"}
                />

                {/* X-axis month label (sentence case, mono) */}
                <text
                  x={centerX}
                  y={height - 8}
                  textAnchor="middle"
                  fill={d.isCurrent || isHovered ? "#EDEDED" : "#85858B"}
                  fontSize={12}
                  fontFamily="var(--font-mono)"
                >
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
