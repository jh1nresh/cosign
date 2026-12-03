"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";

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
        setError(data.error || "Invalid admin token.");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while verifying token.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] px-6">
      <div className="w-full max-w-md rounded-2xl border border-[#DDD6CA] bg-white p-8 shadow-sm">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#14532D] text-[#FAF9F6]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-5 font-editorial text-3xl font-normal text-[#141413]">
          Unlock Agency Studio
        </h1>
        <p className="mt-2 text-sm text-[#57534E]">
          This Cosine instance is protected by{" "}
          <code className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-xs">
            COSIGN_ADMIN_TOKEN
          </code>
          . Enter your studio token to manage proposals.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#141413]">
              Studio Admin Token
            </label>
            <input
              type="password"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Enter COSIGN_ADMIN_TOKEN"
              className="mt-1.5 w-full rounded-lg border border-[#D6CFC4] bg-[#FAF9F6] px-3.5 py-2.5 font-mono text-sm focus:border-[#14532D] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#0F3F22] disabled:opacity-60"
          >
            {loading ? "Verifying…" : "Unlock Studio"}
          </button>
        </form>

        <div className="mt-6 border-t border-[#EFECE6] pt-4 text-center">
          <Link href="/" className="text-xs text-[#57534E] hover:text-[#141413]">
            ← Return to Cosine Landing Page
          </Link>
        </div>
      </div>
    </div>
  );
}
