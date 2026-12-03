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

  const canvasHeight = compact ? 112 : 144;

  useEffect(() => {
    if (signatureType !== "drawn") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(rect.width, 280);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(canvasHeight * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#141413";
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
    // Draw a dot in case of short tap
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
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="inline-flex rounded-md border border-[#E5E0D8] bg-[#F2EFE9] p-0.5 text-xs">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onSignatureTypeChange("drawn");
              onSignatureDataChange("");
            }}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition ${
              signatureType === "drawn"
                ? "bg-white text-[#141413] shadow-xs"
                : "text-[#57534E] hover:text-[#141413]"
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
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
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition ${
              signatureType === "typed"
                ? "bg-white text-[#141413] shadow-xs"
                : "text-[#57534E] hover:text-[#141413]"
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            Type
          </button>
        </div>

        {signatureType === "drawn" && (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || !hasDrawnInk}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] transition hover:text-[#141413] disabled:opacity-40"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear pad
          </button>
        )}
      </div>

      {signatureType === "drawn" ? (
        <div className="relative overflow-hidden rounded-lg border border-[#D6CFC4] bg-white">
          <canvas
            ref={canvasRef}
            style={{ height: `${canvasHeight}px` }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block w-full cursor-crosshair touch-none"
          />
          <div className="pointer-events-none absolute inset-x-5 bottom-5 border-b border-dashed border-[#D6CFC4]" />
          {!hasDrawnInk && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="font-mono text-[11px] tracking-wide text-[#A8A29E] uppercase">
                Sign above the baseline
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-[#D6CFC4] bg-white p-4">
          <input
            type="text"
            disabled={disabled}
            value={signatureData}
            onChange={(e) => onSignatureDataChange(e.target.value)}
            placeholder={defaultTypedName || "Type your full legal name"}
            maxLength={120}
            className="w-full border-b border-dashed border-[#D6CFC4] bg-transparent pb-2 font-editorial text-3xl italic text-[#141413] placeholder:text-[#C8C2B8] focus:border-[#14532D] focus:outline-none"
          />
          <p className="mt-2 font-mono text-[10px] tracking-wider text-[#78716C] uppercase">
            Electronic signature rendering · SHA-256 hashed on acceptance
          </p>
        </div>
      )}
    </div>
  );
}
