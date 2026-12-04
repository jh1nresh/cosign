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
const DRAWN_PNG_PREFIX = "data:image/png;base64,";
const DRAWN_PNG_REGEX = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Strictly validates that a URL uses an allowed safe scheme (https:, http:, or root-relative /path).
 * Rejects javascript:, data:, vbscript:, file:, protocol-relative //evil.com, backslashes, and control chars.
 */
export function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;

  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("\\");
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
  return trimmed && isSafeUrl(trimmed) ? trimmed : null;
}

export function sanitizePlainText(input: unknown, maxLength: number, fieldName: string): string {
  if (typeof input !== "string") {
    throw new SecurityValidationError(`${fieldName} must be a string.`);
  }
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

export function validateIsoDate(raw: unknown, fieldName = "validUntil"): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const cleaned = sanitizePlainText(raw, 20, fieldName);
  if (!cleaned) return null;
  if (!ISO_DATE_REGEX.test(cleaned)) {
    throw new SecurityValidationError(`${fieldName} must be a valid YYYY-MM-DD date.`);
  }
  const parsed = new Date(`${cleaned}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== cleaned) {
    throw new SecurityValidationError(`${fieldName} is not a real calendar date.`);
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

function hasValidPngMagicHeader(base64Body: string): boolean {
  if (base64Body.length < 16 || base64Body.length % 4 !== 0) return false;
  const header = Buffer.from(base64Body.slice(0, 16), "base64");
  if (header.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (header[i] !== PNG_MAGIC[i]) return false;
  }
  return true;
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
    if (!DRAWN_PNG_REGEX.test(trimmed) || !hasValidPngMagicHeader(trimmed.slice(DRAWN_PNG_PREFIX.length))) {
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
