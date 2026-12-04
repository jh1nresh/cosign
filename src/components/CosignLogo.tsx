import React from "react";

export interface CosignLogoProps {
  /** Pixel size for width and height. Sharp at 16, 20, 24, 28, and 32. */
  size?: number;
  /** "dark" renders Warm Ivory (#EFE9DE) on dark backgrounds; "light" renders Espresso Ink (#1F1B16) on warm paper. */
  tone?: "dark" | "light";
  /** Renders the geometric mark inside an architectural rounded tile frame. */
  framed?: boolean;
  className?: string;
}

/**
 * Cosign geometric brand mark:
 * Dual-arc interlocking "C" (agency + client co-signing seal),
 * architectural signature baseline, and a single brushed-brass (#C9A66B) nib-tip dot.
 * Strictly flat vector geometry — zero gradients, zero blur, zero sparkles.
 */
export function CosignLogo({
  size = 28,
  tone = "dark",
  framed = false,
  className,
}: CosignLogoProps) {
  const ink = tone === "dark" ? "#EFE9DE" : "#1F1B16";
  const brass = "#C9A66B";
  const tileFill = tone === "dark" ? "#1C1A18" : "#FDFBF7";
  const tileStrokeOpacity = tone === "dark" ? 0.18 : 0.14;

  const coreMark = (
    <>
      {/* Outer architectural C arc (agency seal) */}
      <path
        d="M 16.85 5.18 A 7.2 7.2 0 1 0 16.85 14.82"
        fill="none"
        stroke={ink}
        strokeWidth="2.1"
        strokeLinecap="butt"
      />
      {/* Inner interlocking C arc (client countersignature) */}
      <path
        d="M 13.71 7.55 A 3.3 3.3 0 1 0 13.71 12.45"
        fill="none"
        stroke={ink}
        strokeWidth="1.9"
        strokeLinecap="butt"
      />
      {/* Architectural signature baseline */}
      <path
        d="M 3.75 21.25 H 20.25"
        fill="none"
        stroke={ink}
        strokeWidth="1.75"
        strokeLinecap="square"
      />
      {/* Single brushed-brass nib-tip / contract seal accent */}
      <circle cx="18.6" cy="10" r="1.85" fill={brass} />
    </>
  );

  if (framed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={className}
      >
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="6.5"
          fill={tileFill}
          stroke={ink}
          strokeOpacity={tileStrokeOpacity}
          strokeWidth="1.25"
        />
        <g transform="translate(4 4)">{coreMark}</g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {coreMark}
    </svg>
  );
}
