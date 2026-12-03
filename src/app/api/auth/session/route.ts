import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  deriveAdminSessionCookieValue,
  isAdminAuthRequired,
  isRequestAuthorizedAdmin,
  verifyAdminToken,
} from "@/lib/auth";

export async function GET(request: NextRequest) {
  return NextResponse.json({
    authRequired: isAdminAuthRequired(),
    authenticated: isRequestAuthorizedAdmin(request),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { token?: string };
    const token = typeof body?.token === "string" ? body.token.trim() : "";

    if (!verifyAdminToken(token)) {
      return NextResponse.json(
        { error: "Invalid studio admin token." },
        { status: 401 }
      );
    }

    const res = NextResponse.json({ authenticated: true });
    if (isAdminAuthRequired()) {
      res.cookies.set(ADMIN_COOKIE_NAME, deriveAdminSessionCookieValue(token), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7, // 7 days
      });
    }
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}
