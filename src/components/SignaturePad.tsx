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

  const canvasHeight = compact ? 104 : 136;

  useEffect(() => {
    if (signatureType !== "drawn") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(rect.width, 260);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(canvasHeight * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1F1B16";
    hasStrokeRef.current = false;
    setHasDrawnInk(false);
  }, [signatureType, canvasHeight]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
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
    const canvas = canvasRef.current;
    if (canvas && hasStrokeRef.current) {
      onSignatureDataChange(canvas.toDataURL("image/png"));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    setHasDrawnInk(false);
    onSignatureDataChange("");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-[8px] border border-[#1F1B16]/[0.08] bg-[#EFE9DF] p-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onSignatureTypeChange("drawn");
              onSignatureDataChange("");
            }}
            className={`inline-flex h-7 items-center gap-2 rounded-[4px] px-3 text-[13px] font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/40 ${
              signatureType === "drawn"
                ? "bg-[#FDFBF7] text-[#1F1B16] shadow-[0_1px_2px_rgba(31,27,22,0.06)]"
                : "text-[#5E554A] hover:text-[#1F1B16]"
            }`}
          >
            <PenTool className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
            Draw
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onSignatureTypeChange("typed");
              onSignatureDataChange(
                signatureType === "typed" ? signatureData : defaultTypedName
              );
            }}
            className={`inline-flex h-7 items-center gap-2 rounded-[4px] px-3 text-[13px] font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C6A2E]/40 ${
              signatureType === "typed"
                ? "bg-[#FDFBF7] text-[#1F1B16] shadow-[0_1px_2px_rgba(31,27,22,0.06)]"
                : "text-[#5E554A] hover:text-[#1F1B16]"
            }`}
          >
            <Type className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
            Type
          </button>
        </div>

        {signatureType === "drawn" && (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || !hasDrawnInk}
            className="inline-flex h-8 items-center gap-2 rounded-[6px] px-2 text-[12px] font-medium text-[#5E554A] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#1F1B16] disabled:opacity-35"
          >
            <Eraser className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
            Clear
          </button>
        )}
      </div>

      {signatureType === "drawn" ? (
        <div className="relative overflow-hidden rounded-[8px] border border-[#1F1B16]/[0.12] bg-[#FDFBF7]">
          <canvas
            ref={canvasRef}
            style={{ height: `${canvasHeight}px` }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block w-full cursor-crosshair touch-none"
          />
          <div className="pointer-events-none absolute inset-x-4 bottom-6 h-px bg-[#1F1B16]/[0.18]" />
          {!hasDrawnInk && (
            <div className="pointer-events-none absolute inset-x-4 bottom-2 flex items-center justify-between">
              <span className="text-[12px] tracking-[0.01em] text-[#7B7266]">
                Sign above the line
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[8px] border border-[#1F1B16]/[0.12] bg-[#FDFBF7] p-4">
          <input
            type="text"
            disabled={disabled}
            value={signatureData}
            onChange={(e) => onSignatureDataChange(e.target.value)}
            placeholder={defaultTypedName || "Full legal name"}
            maxLength={120}
            className="w-full border-b border-[#1F1B16]/20 bg-transparent pb-2 font-editorial text-[28px] leading-tight font-normal tracking-[-0.01em] text-[#1F1B16] placeholder:text-[#7B7266]/50 focus:border-[#8C6A2E] focus:outline-none"
          />
          <p className="mt-2 font-mono text-[12px] tracking-[0.01em] text-[#7B7266]">
            Sealed with SHA-256 on acceptance
          </p>
        </div>
      )}
    </div>
  );
}
