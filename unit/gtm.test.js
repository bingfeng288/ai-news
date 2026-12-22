import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GTM_START,
  GTM_END,
  normalizeContainerId,
  loadGtmConfig,
  renderGtmScript,
} from "../scripts/lib/gtm.mjs";
import { renderArticlePage, renderArchivePage } from "../scripts/lib/site-gen.mjs";

const ID = "GTM-5H9RBDFF";
const ARTICLE = {
  id: 0,
  date: "2026-12-22",
  publishedAt: "2026-12-22T11:11:37+08:00",
  category: "llm",
  image: "https://images.example.com/a.jpg",
  en: { title: "Model X", excerpt: "A new model.", content: "Details here." },
  zh: { title: "模型 X", excerpt: "新模型。", content: "详情。" },
};

describe("GTM container ID validation", () => {
  it("accepts and normalizes GTM container IDs", () => {
    expect(normalizeContainerId(`  ${ID}  `)).toBe(ID);
    expect(normalizeContainerId("gtm-ab12cd3")).toBe("GTM-AB12CD3");
  });

  it("rejects empty, short, long, placeholder and injection strings", () => {
    for (const bad of [
      "", "   ", null, undefined, "GTM-123", "GTM-" + "A".repeat(25),
      "GTM-XXXXXXX", "GTM-XXXXXXXX", "YOUR_GTM_ID", "REPLACE_ME", "TODO",
      'GTM-5H9R" ;alert(1);//', '<script>alert(1)</script>', "UA-123456-1",
    ]) {
      expect(normalizeContainerId(bad)).toBe("");
    }
  });
});

describe("loadGtmConfig", () => {
  it("reads containerId and consentMode from gtm.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-cfg-"));
    try {
      const p = join(dir, "gtm.json");
      writeFileSync(p, JSON.stringify({ containerId: ID, enabled: true, consentMode: "on-consent" }));
      expect(loadGtmConfig({ configPath: p, env: {} })).toEqual({
        containerId: ID, enabled: true, consentMode: "on-consent",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("lets env override the file and honors GTM_ENABLED=false", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-cfg-"));
    try {
      const p = join(dir, "gtm.json");
      writeFileSync(p, JSON.stringify({ containerId: ID, enabled: true }));
      expect(loadGtmConfig({ configPath: p, env: { GTM_CONTAINER_ID: "GTM-ZZ99887" } }).containerId)
        .toBe("GTM-ZZ99887");
      expect(loadGtmConfig({ configPath: p, env: { GTM_ENABLED: "false" } }).containerId)
        .toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never throws on invalid JSON or missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "gtm-cfg-"));
    try {
      const p = join(dir, "gtm.json");
      writeFileSync(p, "{broken json");
      expect(loadGtmConfig({ configPath: p, env: {} }).containerId).toBe("");
      expect(loadGtmConfig({ configPath: join(dir, "missing.json"), env: {} }).containerId).toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("renderGtmScript", () => {
  it("returns empty string when disabled or missing ID", () => {
    expect(renderGtmScript({})).toBe("");
    expect(renderGtmScript({ containerId: "GTM-XXXXXXX" })).toBe("");
  });

  it("emits the exact GTM loader and dataLayer snippet", () => {
    const html = renderGtmScript({ containerId: ID });
    expect(html).toBe(`<script async src="https://www.googletagmanager.com/gtm.js?id=${ID}"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
</script>`);
    expect(html).not.toContain("ai-news:consent");
  });

  it("defers loading until consent event in on-consent mode", () => {
    const html = renderGtmScript({ containerId: ID, consentMode: "on-consent" });
    expect(html).toContain("addEventListener('ai-news:consent'");
    expect(html).toContain(`https://www.googletagmanager.com/gtm.js?id=${ID}`);
    expect(html).not.toContain("</script><script");
  });
});

describe("site-wide injection points", () => {
  it("index.html carries the GTM marker block with the configured container", () => {
    const html = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../index.html"), "utf8");
    expect(html).toContain(GTM_START);
    expect(html).toContain(GTM_END);
    expect(html).toContain(`https://www.googletagmanager.com/gtm.js?id=${ID}`);
  });

  it("injects analytics into standalone article and archive pages", () => {
    const snippet = renderGtmScript({ containerId: ID });
    const article = renderArticlePage(ARTICLE, { analyticsHtml: snippet });
    const archive = renderArchivePage("2026-12-22", [ARTICLE], { analyticsHtml: snippet });
    expect(article).toContain(`https://www.googletagmanager.com/gtm.js?id=${ID}`);
    expect(article).toContain("window.dataLayer = window.dataLayer || [];");
    expect(archive).toContain(ID);
    expect(renderArticlePage(ARTICLE, { analyticsHtml: "" })).not.toContain("googletagmanager.com");
  });
});
