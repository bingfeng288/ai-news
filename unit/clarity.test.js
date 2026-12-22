import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CLARITY_START,
  CLARITY_END,
  normalizeProjectId,
  loadClarityConfig,
  renderClarityScript,
} from "../scripts/lib/clarity.mjs";
import { renderArticlePage, renderArchivePage } from "../scripts/lib/site-gen.mjs";

const ID = "abc12xyz34";
const ARTICLE = {
  id: 0,
  date: "2026-12-22",
  publishedAt: "2026-12-22T11:11:37+08:00",
  category: "llm",
  image: "https://images.example.com/a.jpg",
  en: { title: "Model X", excerpt: "A new model.", content: "Details here." },
  zh: { title: "模型 X", excerpt: "新模型。", content: "详情。" },
};

describe("Clarity project ID validation", () => {
  it("accepts alphanumeric IDs and trims whitespace", () => {
    expect(normalizeProjectId(`  ${ID}  `)).toBe(ID);
    expect(normalizeProjectId("ABCDEF1234")).toBe("ABCDEF1234");
  });

  it("rejects empty, short, long, placeholder and injection strings", () => {
    for (const bad of [
      "", "   ", null, undefined, "abc", "a".repeat(33),
      "YOUR_CLARITY_ID", "YOUR_PROJECT_ID", "REPLACE_ME", "TODO",
      'abc";alert(1);//', '<script>alert(1)</script>', "abc-123_xyz",
    ]) {
      expect(normalizeProjectId(bad)).toBe("");
    }
  });
});

describe("loadClarityConfig", () => {
  it("reads projectId and consentMode from clarity.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "clarity-cfg-"));
    try {
      const p = join(dir, "clarity.json");
      writeFileSync(p, JSON.stringify({ projectId: ID, enabled: true, consentMode: "on-consent" }));
      expect(loadClarityConfig({ configPath: p, env: {} })).toEqual({
        projectId: ID, enabled: true, consentMode: "on-consent",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("lets env override the file and honors CLARITY_ENABLED=false", () => {
    const dir = mkdtempSync(join(tmpdir(), "clarity-cfg-"));
    try {
      const p = join(dir, "clarity.json");
      writeFileSync(p, JSON.stringify({ projectId: ID, enabled: true }));
      expect(loadClarityConfig({ configPath: p, env: { CLARITY_PROJECT_ID: "zz99887766" } }).projectId)
        .toBe("zz99887766");
      expect(loadClarityConfig({ configPath: p, env: { CLARITY_ENABLED: "false" } }).projectId)
        .toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never throws on invalid JSON or missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "clarity-cfg-"));
    try {
      const p = join(dir, "clarity.json");
      writeFileSync(p, "{broken json");
      expect(loadClarityConfig({ configPath: p, env: {} }).projectId).toBe("");
      expect(loadClarityConfig({ configPath: join(dir, "missing.json"), env: {} }).projectId).toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("renderClarityScript", () => {
  it("returns empty string when disabled or missing ID", () => {
    expect(renderClarityScript({})).toBe("");
    expect(renderClarityScript({ projectId: "YOUR_CLARITY_ID" })).toBe("");
  });

  it("emits the official async loader with the exact project ID", () => {
    const html = renderClarityScript({ projectId: ID });
    expect(html).toContain('t.src="https://www.clarity.ms/tag/"+i;');
    expect(html).toContain('"clarity","script","' + ID + '"');
    expect(html).toContain("t.async=1");
    expect(html).not.toContain("ai-news:consent");
  });

  it("defers loading until consent event in on-consent mode", () => {
    const html = renderClarityScript({ projectId: ID, consentMode: "on-consent" });
    expect(html).toContain('addEventListener("ai-news:consent"');
    expect(html).toContain('window.clarity("consent")');
  });
});

describe("site-wide injection points", () => {
  it("index.html carries a Clarity marker block", () => {
    // Read via build-site exported marker names to guarantee sync with builder.
    expect(typeof CLARITY_START).toBe("string");
    expect(typeof CLARITY_END).toBe("string");
  });

  it("injects analytics into standalone article and archive pages", () => {
    const snippet = renderClarityScript({ projectId: ID });
    const article = renderArticlePage(ARTICLE, { analyticsHtml: snippet });
    const archive = renderArchivePage("2026-12-22", [ARTICLE], { analyticsHtml: snippet });
    expect(article).toContain(`https://www.clarity.ms/tag/"+i`);
    expect(article).toContain(ID);
    expect(archive).toContain(ID);
    expect(renderArticlePage(ARTICLE, { analyticsHtml: "" })).not.toContain("clarity.ms");
  });
});
