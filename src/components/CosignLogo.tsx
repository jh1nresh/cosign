import React from "react";

export interface CosignLogoProps {
  size?: number;
  tone?: "dark" | "light";
  framed?: boolean;
  className?: string;
}

/** Dual-arc interlocking "C" co-signing seal + baseline + brushed-brass nib dot (flat vector geometry). */
export function CosignLogo({ size = 28, tone = "dark", framed = false, className }: CosignLogoProps) {
  const ink = tone === "dark" ? "#EFE9DE" : "#1F1B16";
  const tileFill = tone === "dark" ? "#1C1A18" : "#FDFBF7";
  const tileStrokeOpacity = tone === "dark" ? 0.18 : 0.14;

  const core = (
    <>
      <path d="M 16.85 5.18 A 7.2 7.2 0 1 0 16.85 14.82" fill="none" stroke={ink} strokeWidth="2.1" strokeLinecap="butt" />
      <path d="M 13.71 7.55 A 3.3 3.3 0 1 0 13.71 12.45" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="butt" />
      <path d="M 3.75 21.25 H 20.25" fill="none" stroke={ink} strokeWidth="1.75" strokeLinecap="square" />
      <circle cx="18.6" cy="10" r="1.85" fill="#C9A66B" />
    </>
  );

  return (
    <svg width={size} height={size} viewBox={framed ? "0 0 32 32" : "0 0 24 24"} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      {framed ? (
        <>
          <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="6.5" fill={tileFill} stroke={ink} strokeOpacity={tileStrokeOpacity} strokeWidth="1.25" />
          <g transform="translate(4 4)">{core}</g>
        </>
      ) : (
        core
      )}
    </svg>
  );
}
