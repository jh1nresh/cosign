"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Type } from "lucide-react";
import { SignatureType } from "@/lib/types";

interface SignaturePadProps {
  signatureType: SignatureType;
  onSignatureTypeChange: (type: SignatureType) => void;
  signatureData: string;
  onSignatureDataChange: (data: string) => void;
  defaultTypedName?: string;
  disabled?: boolean;
  compact?: boolean;
}

export function SignaturePad({
  signatureType,
  onSignatureTypeChange,
  signatureData,
  onSignatureDataChange,
  defaultTypedName = "",
  disabled = false,
  compact = false,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [hasDrawnInk, setHasDrawnInk] = useState(false);

  const padHeight = compact ? 104 : 136;

  useEffect(() => {
    if (signatureType !== "drawn") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(canvas.getBoundingClientRect().width, 260);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(padHeight * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1F1B16";
    hasStrokeRef.current = false;
    setHasDrawnInk(false);
  }, [signatureType, padHeight]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : { x: 0, y: 0 };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.pointerType === "touch") e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.2, pt.y + 0.2);
    ctx.stroke();
    hasStrokeRef.current = true;
    setHasDrawnInk(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (canvasRef.current && hasStrokeRef.current) {
      onSignatureDataChange(canvasRef.current.toDataURL("image/png"));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    hasStrokeRef.current = false;
    setHasDrawnInk(false);
    onSignatureDataChange("");
  };

  const tabClass = (active: boolean) =>
    `inline-flex h-7 items-center gap-2 rounded-[4px] px-3 text-[13px] font-medium transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/45 ${
      active ? "bg-[#FDFBF7] text-[#1F1B16] shadow-[0_1px_2px_rgba(31,27,22,0.06)]" : "text-[#5E554A] hover-fine:hover:text-[#1F1B16]"
    }`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-[8px] border border-[#1F1B16]/[0.08] bg-[#EFE9DF] p-1">
          <button type="button" disabled={disabled} onClick={() => { onSignatureTypeChange("drawn"); onSignatureDataChange(""); }} className={tabClass(signatureType === "drawn")}>
            <PenTool className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
            Draw
          </button>
          <button type="button" disabled={disabled} onClick={() => { onSignatureTypeChange("typed"); onSignatureDataChange(signatureType === "typed" ? signatureData : defaultTypedName); }} className={tabClass(signatureType === "typed")}>
            <Type className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
            Type
          </button>
        </div>

        <button
          type="button"
          onClick={handleClear}
          disabled={disabled || signatureType !== "drawn" || !hasDrawnInk}
          className={`inline-flex h-8 items-center gap-2 rounded-[6px] px-2 text-[12px] font-medium text-[#5E554A] transition-[opacity,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] hover-fine:hover:text-[#1F1B16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/45 ${
            signatureType === "drawn" ? "disabled:opacity-35" : "pointer-events-none opacity-0"
          }`}
        >
          <Eraser className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
          Clear
        </button>
      </div>

      {/* Fixed height container prevents CLS when toggling Draw <-> Type */}
      {signatureType === "drawn" ? (
        <div style={{ height: `${padHeight}px` }} className="relative overflow-hidden rounded-[8px] border border-[#1F1B16]/[0.12] bg-[#FDFBF7]">
          <canvas
            ref={canvasRef}
            style={{ height: `${padHeight}px`, touchAction: "none" }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block w-full cursor-crosshair select-none touch-none"
          />
          <div className="pointer-events-none absolute inset-x-4 bottom-6 h-px bg-[#1F1B16]/[0.18]" />
          {!hasDrawnInk && (
            <span className="pointer-events-none absolute inset-x-4 bottom-2 text-[12px] tracking-[0.01em] text-[#7B7266]">
              Sign above the line
            </span>
          )}
        </div>
      ) : (
        <div style={{ height: `${padHeight}px` }} className="flex flex-col justify-center rounded-[8px] border border-[#1F1B16]/[0.12] bg-[#FDFBF7] px-4">
          <input
            type="text"
            disabled={disabled}
            value={signatureData}
            onChange={(e) => onSignatureDataChange(e.target.value)}
            placeholder={defaultTypedName || "Full legal name"}
            maxLength={120}
            className="w-full border-b border-[#1F1B16]/20 bg-transparent pb-1.5 font-editorial text-[24px] leading-tight font-normal tracking-[-0.01em] text-[#1F1B16] placeholder:text-[#7B7266]/50 focus:border-[#8C6A2E] focus:outline-none sm:text-[28px]"
          />
          <p className="mt-2 font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
            Sealed with SHA-256 on acceptance
          </p>
        </div>
      )}
    </div>
  );
}
