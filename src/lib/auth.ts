import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "cosign_admin_session";
const configuredToken = () => (process.env.COSIGN_ADMIN_TOKEN || "").trim();
export const isAdminAuthRequired = () => configuredToken().length > 0;

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export const deriveAdminSessionCookieValue = (token: string) =>
  createHmac("sha256", token).update("cosign-admin-session-v1").digest("hex");

export function verifyAdminToken(candidate: string): boolean {
  const configured = configuredToken();
  return !configured || (Boolean(candidate) && safeEqual(candidate, configured));
}

export function verifyAdminCookie(cookieValue: string | undefined): boolean {
  const configured = configuredToken();
  return !configured || (Boolean(cookieValue) && safeEqual(cookieValue!, deriveAdminSessionCookieValue(configured)));
}

export function isRequestAuthorizedAdmin(request: Request | NextRequest): boolean {
  const configured = configuredToken();
  if (!configured) return true;

  const auth = request.headers.get("authorization") || "";
  if (auth.startsWith("Bearer ") && safeEqual(auth.slice(7).trim(), configured)) return true;

  const cookieHeader = request.headers.get("cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === ADMIN_COOKIE_NAME && verifyAdminCookie(decodeURIComponent(part.slice(idx + 1).trim()))) {
      return true;
    }
  }
  return false;
}
