import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLOUDFLARE_START,
  CLOUDFLARE_END,
  normalizeToken,
  loadCloudflareConfig,
  renderCloudflareScript,
} from "../scripts/lib/cloudflare.mjs";
import { renderArticlePage, renderArchivePage } from "../scripts/lib/site-gen.mjs";

const CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../cloudflare.json");
const TOKEN = JSON.parse(readFileSync(CONFIG_PATH, "utf8")).token;
const ARTICLE = {
  id: 0,
  date: "2026-12-22",
  publishedAt: "2026-12-22T11:11:37+08:00",
  category: "llm",
  image: "https://images.example.com/a.jpg",
  en: { title: "Model X", excerpt: "A new model.", content: "Details here." },
  zh: { title: "模型 X", excerpt: "新模型。", content: "详情。" },
};

describe("Cloudflare Web Analytics token validation", () => {
  it("accepts and trims 32-character hex tokens", () => {
    expect(normalizeToken(`  ${TOKEN}  `)).toBe(TOKEN);
    expect(normalizeToken("ABCDEF0123456789ABCDEF0123456789")).toBe("ABCDEF0123456789ABCDEF0123456789");
  });

  it("rejects empty, short, long, placeholder and injection strings", () => {
    for (const bad of [
      "", "   ", null, undefined, "abc123", "a".repeat(33),
      "00000000000000000000000000000000", "YOUR_TOKEN", "REPLACE_ME", "TODO",
      'f0073b27bbb7464ba3f29b71426c5ee8";alert(1);//', "<script>alert(1)</script>",
      "GTM-5H9RBDFF",
    ]) {
      expect(normalizeToken(bad)).toBe("");
    }
  });
});

describe("loadCloudflareConfig", () => {
  it("reads token from cloudflare.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-cfg-"));
    try {
      const p = join(dir, "cloudflare.json");
      writeFileSync(p, JSON.stringify({ token: TOKEN, enabled: true }));
      expect(loadCloudflareConfig({ configPath: p, env: {} })).toEqual({ token: TOKEN, enabled: true });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("lets env override the file and honors CF_ANALYTICS_ENABLED=false", () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-cfg-"));
    try {
      const p = join(dir, "cloudflare.json");
      writeFileSync(p, JSON.stringify({ token: TOKEN, enabled: true }));
      expect(loadCloudflareConfig({ configPath: p, env: { CF_ANALYTICS_TOKEN: "abcdef0123456789abcdef0123456789" } }).token)
        .toBe("abcdef0123456789abcdef0123456789");
      expect(loadCloudflareConfig({ configPath: p, env: { CF_ANALYTICS_ENABLED: "false" } }).token)
        .toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never throws on invalid JSON or missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-cfg-"));
    try {
      const p = join(dir, "cloudflare.json");
      writeFileSync(p, "{broken json");
      expect(loadCloudflareConfig({ configPath: p, env: {} }).token).toBe("");
      expect(loadCloudflareConfig({ configPath: join(dir, "missing.json"), env: {} }).token).toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("renderCloudflareScript", () => {
  it("returns empty string when disabled or missing token", () => {
    expect(renderCloudflareScript({})).toBe("");
    expect(renderCloudflareScript({ token: "YOUR_TOKEN" })).toBe("");
  });

  it("emits the official module beacon snippet with the exact token", () => {
    const html = renderCloudflareScript({ token: TOKEN });
    expect(html).toBe(`<!-- Cloudflare Web Analytics -->
<script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${TOKEN}"}'></script>
<!-- End Cloudflare Web Analytics -->`);
  });
});

describe("site-wide injection points", () => {
  it("index.html carries the Cloudflare marker block with the configured token", () => {
    const html = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../index.html"), "utf8");
    expect(html).toContain(CLOUDFLARE_START);
    expect(html).toContain(CLOUDFLARE_END);
    expect(html).toContain(`data-cf-beacon='{"token": "${TOKEN}"}'`);
  });

  it("injects the beacon into standalone article and archive pages", () => {
    const snippet = renderCloudflareScript({ token: TOKEN });
    const article = renderArticlePage(ARTICLE, { analyticsHtml: snippet });
    const archive = renderArchivePage("2026-12-22", [ARTICLE], { analyticsHtml: snippet });
    expect(article).toContain("static.cloudflareinsights.com/beacon.min.js");
    expect(article).toContain(TOKEN);
    expect(archive).toContain(TOKEN);
    expect(renderArticlePage(ARTICLE, { analyticsHtml: "" })).not.toContain("cloudflareinsights.com");
  });
});
