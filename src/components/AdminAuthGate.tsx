"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

interface AdminAuthGateProps {
  onAuthenticated: () => void;
}

export function AdminAuthGate({ onAuthenticated }: AdminAuthGateProps) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid studio token");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while verifying token");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#141415] px-6 text-[#EDEDED]">
      <div className="w-full max-w-md rounded-[16px] border border-[#EDEDED]/[0.08] bg-[#19191B] p-8">
        <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#232325] text-[#EDEDED]">
          <Lock className="h-4 w-4 text-[#C9A66B]" strokeWidth={1.5} />
        </div>
        <h1 className="mt-5 text-[24px] leading-tight font-medium tracking-[-0.02em] text-[#EDEDED]">
          Unlock agency studio
        </h1>
        <p className="mt-2 text-[14px] leading-6 text-[#A1A1A6]">
          This Cosign instance is protected by{" "}
          <code className="rounded-[4px] bg-[#232325] px-1.5 py-0.5 font-mono text-[12px] text-[#EDEDED]">
            COSIGN_ADMIN_TOKEN
          </code>
          . Enter your studio token to manage proposals.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-[#A1A1A6]">
              Studio admin token
            </label>
            <input
              type="password"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Enter COSIGN_ADMIN_TOKEN"
              className="mt-2 h-10 w-full rounded-[8px] border border-[#EDEDED]/[0.10] bg-[#141415] px-3 font-mono text-[13px] text-[#EDEDED] placeholder:text-[#85858B] focus:border-[#C9A66B] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-[8px] border border-[#E5484D]/30 bg-[#E5484D]/10 px-3 py-2 text-[13px] text-[#E5484D]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-10 w-full rounded-[8px] bg-[#EDEDED] px-4 text-[14px] font-medium text-[#0F0F10] transition-colors duration-150 hover:bg-[#DCDCE0] active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? "Verifying…" : "Unlock studio"}
          </button>
        </form>

        <div className="mt-6 border-t border-[#EDEDED]/[0.08] pt-4 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] text-[#85858B] transition-colors duration-150 hover:text-[#EDEDED]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Return to Cosign
          </Link>
        </div>
      </div>
    </div>
  );
}
