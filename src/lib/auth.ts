import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "cosign_admin_session";

function getConfiguredAdminToken(): string {
  return (process.env.COSIGN_ADMIN_TOKEN || "").trim();
}

export function isAdminAuthRequired(): boolean {
  return getConfiguredAdminToken().length > 0;
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Derives a deterministic session cookie MAC from the configured admin token
 * so the raw secret is never stored directly in cookies.
 */
export function deriveAdminSessionCookieValue(token: string): string {
  return createHmac("sha256", token)
    .update("cosine-admin-session-v1")
    .digest("hex");
}

export function verifyAdminToken(candidateToken: string): boolean {
  const configured = getConfiguredAdminToken();
  if (!configured) return true; // Local zero-config demo mode
  if (!candidateToken) return false;
  return safeEqualString(candidateToken, configured);
}

export function verifyAdminCookie(cookieValue: string | undefined): boolean {
  const configured = getConfiguredAdminToken();
  if (!configured) return true;
  if (!cookieValue) return false;
  const expected = deriveAdminSessionCookieValue(configured);
  return safeEqualString(cookieValue, expected);
}

/**
 * Checks whether an incoming Request / NextRequest is authorized for /api/admin/* endpoints.
 * When COSIGN_ADMIN_TOKEN is configured:
 *   - Accepts `Authorization: Bearer <token>`
 *   - Or valid `cosign_admin_session` HttpOnly cookie
 *   - Otherwise returns false (caller responds 401 Unauthorized)
 * When COSIGN_ADMIN_TOKEN is unset:
 *   - Allows local self-host / demo studio access seamlessly.
 */
export function isRequestAuthorizedAdmin(request: Request | NextRequest): boolean {
  const configured = getConfiguredAdminToken();
  if (!configured) {
    return true;
  }

  const authHeader = request.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (safeEqualString(bearer, configured)) {
      return true;
    }
  }

  // Parse cookie header
  const cookieHeader = request.headers.get("cookie") || "";
  if (cookieHeader) {
    const cookies = cookieHeader.split(";").map((part) => part.trim());
    for (const entry of cookies) {
      const idx = entry.indexOf("=");
      if (idx === -1) continue;
      const name = entry.slice(0, idx).trim();
      const val = decodeURIComponent(entry.slice(idx + 1).trim());
      if (name === ADMIN_COOKIE_NAME && verifyAdminCookie(val)) {
        return true;
      }
    }
  }

  return false;
}
