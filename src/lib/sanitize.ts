import { SignatureType } from "./types";

export class SecurityValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "SecurityValidationError";
    this.statusCode = statusCode;
  }
}

const MAX_DRAWN_SIGNATURE_BYTES = 260_000; // ~260KB cap for canvas PNG data URI
const DRAWN_PNG_REGEX = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Strictly validates that a URL uses an allowed safe scheme (https:, http:, or root-relative /path).
 * Rejects javascript:, data:, vbscript:, file:, protocol-relative //evil.com, and control characters.
 */
export function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true; // empty optional URL is allowed

  // Reject ASCII control characters, whitespace injection, or null bytes
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return false;
  }

  // Allow safe relative paths like /p/demo (but reject protocol-relative //host)
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.startsWith("/\\");
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function assertSafeUrl(raw: string | undefined | null, fieldName = "url"): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (!isSafeUrl(trimmed)) {
    throw new SecurityValidationError(
      `Invalid or unsafe URL in ${fieldName}: only https://, http://, or relative / paths are allowed.`
    );
  }
  return trimmed;
}

export function sanitizeUrlForHref(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isSafeUrl(trimmed) ? trimmed : null;
}

export function sanitizePlainText(input: unknown, maxLength: number, fieldName: string): string {
  if (typeof input !== "string") {
    throw new SecurityValidationError(`${fieldName} must be a string.`);
  }
  // Strip null bytes and non-printable control chars (preserve \n and \t for multiline prose)
  const cleaned = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (cleaned.length > maxLength) {
    throw new SecurityValidationError(`${fieldName} exceeds maximum length of ${maxLength}.`);
  }
  return cleaned;
}

export function validateEmail(raw: unknown, fieldName = "email"): string {
  const cleaned = sanitizePlainText(raw, 254, fieldName).toLowerCase();
  if (!EMAIL_REGEX.test(cleaned)) {
    throw new SecurityValidationError(`Invalid ${fieldName} address.`);
  }
  return cleaned;
}

export function normalizeSlug(raw: unknown): string {
  const cleaned = sanitizePlainText(raw, 80, "slug")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
  if (!cleaned || !SLUG_REGEX.test(cleaned)) {
    throw new SecurityValidationError("Slug must contain lowercase letters, numbers, and hyphens.");
  }
  return cleaned;
}

export function validateSignaturePayload(
  signatureType: SignatureType,
  signatureData: unknown
): string {
  if (typeof signatureData !== "string") {
    throw new SecurityValidationError("Signature payload must be a string.");
  }
  const trimmed = signatureData.trim();
  if (!trimmed) {
    throw new SecurityValidationError("Signature cannot be empty.");
  }

  if (signatureType === "drawn") {
    if (trimmed.length > MAX_DRAWN_SIGNATURE_BYTES) {
      throw new SecurityValidationError("Drawn signature image exceeds maximum size (260KB).");
    }
    if (!DRAWN_PNG_REGEX.test(trimmed)) {
      throw new SecurityValidationError(
        "Drawn signature must be a valid PNG base64 data URI (data:image/png;base64,...)."
      );
    }
    return trimmed;
  }

  if (signatureType === "typed") {
    const cleaned = sanitizePlainText(trimmed, 120, "typed signature");
    if (cleaned.length < 2) {
      throw new SecurityValidationError("Typed signature must be at least 2 characters.");
    }
    if (/[<>]/.test(cleaned)) {
      throw new SecurityValidationError("Typed signature cannot contain HTML angle brackets.");
    }
    return cleaned;
  }

  throw new SecurityValidationError("Invalid signatureType. Expected 'drawn' or 'typed'.");
}
