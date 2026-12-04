import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { getDbPath } from "../src/lib/db";
import { getDatabaseAdapterInfo } from "../src/lib/db-adapter";
import { dispatchEnterpriseCrmHook, getEnterpriseEntitlements } from "../ee";

const ROOT = path.resolve(__dirname, "..");

function walkFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) results.push(full);
  }
  return results;
}

describe("Mechanically enforced repository, license, hygiene & UI craft invariants", () => {
  it("keeps .gitignore root-anchored for runtime/build directories and blocks .env / .db files", () => {
    const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
    const lines = gitignore.split(/\r?\n/).map((l) => l.trim());
    for (const required of ["/node_modules/", "/.next/", "/data/", "/uploads/", "*.db", "*.db-wal", "*.db-shm", ".env*", "!.env.example"]) {
      expect(lines).toContain(required);
    }
    // Ensure non-root-anchored `data/` or `uploads/` does not accidentally ignore src/data/
    expect(lines).not.toContain("data/");
    expect(lines).not.toContain("uploads/");
  });

  it("tracks zero .env secrets (other than .env.example) and zero SQLite .db files in git", () => {
    const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .filter(Boolean);
    const forbidden = tracked.filter(
      (f) =>
        /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example") ||
        /\.db(-wal|-shm)?$/.test(f)
    );
    expect(forbidden).toEqual([]);
  });

  it("contains zero stale 'cosine' brand leaks across tracked text files", () => {
    const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .filter((f) => /\.(ts|tsx|mjs|js|css|json|md|sql|yml|yaml|svg)$/.test(f) && f !== "package-lock.json");

    const leaks: string[] = [];
    for (const rel of tracked) {
      if (rel === "tests/repo-invariants.test.ts") continue;
      const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
      if (/\bcosine\b/i.test(content)) leaks.push(rel);
    }
    expect(leaks).toEqual([]);
  });

  it("ships the complete verbatim GNU AGPL-3.0 LICENSE file", () => {
    const license = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8");
    expect(license.length).toBeGreaterThan(30_000);
    expect(license).toContain("GNU AFFERO GENERAL PUBLIC LICENSE");
    expect(license).toContain("Version 3, 19 November 2007");
  });

  it("routes SQLite to writable /tmp/cosign/cosign.db under VERCEL=1", () => {
    const prevVercel = process.env.VERCEL;
    const prevDbPath = process.env.COSIGN_DB_PATH;
    try {
      delete process.env.COSIGN_DB_PATH;
      process.env.VERCEL = "1";
      expect(getDbPath()).toBe(path.join("/tmp", "cosign", "cosign.db"));
      expect(getDatabaseAdapterInfo().target).toBe("/tmp/cosign/cosign.db");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevDbPath === undefined) delete process.env.COSIGN_DB_PATH;
      else process.env.COSIGN_DB_PATH = prevDbPath;
    }
  });

  it("enforces clean ee/ open-core commercial entitlement boundaries", async () => {
    const community = getEnterpriseEntitlements("");
    expect(community.tier).toBe("community");
    expect(community.licensed).toBe(false);
    expect(Object.values(community.features).every((v) => v === false)).toBe(true);

    const pro = getEnterpriseEntitlements("cosign_pro_1234567890abcdef");
    expect(pro.tier).toBe("cloud_pro");
    expect(pro.licensed).toBe(true);
    expect(pro.features.remove_branding_badge).toBe(true);
    expect(pro.features.multi_signer_approvals).toBe(false);

    const ent = getEnterpriseEntitlements("cosign_ent_1234567890abcdef");
    expect(ent.tier).toBe("enterprise");
    expect(ent.features.multi_signer_approvals).toBe(true);

    const prevKey = process.env.COSIGN_LICENSE_KEY;
    try {
      delete process.env.COSIGN_LICENSE_KEY;
      const hookRes = await dispatchEnterpriseCrmHook("proposal.signed", {});
      expect(hookRes.dispatched).toBe(false);
    } finally {
      if (prevKey === undefined) delete process.env.COSIGN_LICENSE_KEY;
      else process.env.COSIGN_LICENSE_KEY = prevKey;
    }
  });

  it("enforces unslop & 5-gate /polish UI craft invariants across src/", () => {
    const globals = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    expect(globals).toContain("@custom-variant hover-fine (@media (hover: hover) and (pointer: fine))");
    expect(globals).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(globals).toContain("@media (prefers-reduced-motion: reduce)");

    const sigPad = fs.readFileSync(path.join(ROOT, "src/components/SignaturePad.tsx"), "utf8");
    expect(sigPad).toContain('touchAction: "none"');
    expect(sigPad).toContain("touch-none");

    const logo = fs.readFileSync(path.join(ROOT, "src/components/CosignLogo.tsx"), "utf8");
    expect(logo).not.toMatch(/linearGradient|radialGradient|<filter/i);

    const srcFiles = walkFiles(path.join(ROOT, "src"), [".ts", ".tsx", ".css"]);
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, "utf8");
      // Never allow unbounded `transition-all` or `min-h-screen` regressions
      expect(content, `transition-all found in ${file}`).not.toContain("transition-all");
      expect(content, `min-h-screen found in ${file}`).not.toContain("min-h-screen");
    }
  });
});
