import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BAIDU_START,
  BAIDU_END,
  normalizeVerification,
  loadBaiduConfig,
  renderBaiduMeta,
} from "../scripts/lib/baidu.mjs";
import { renderArticlePage, renderArchivePage, headMeta } from "../scripts/lib/site-gen.mjs";
import { evaluateHomepage } from "../scripts/lib/monitor.mjs";

const CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../baidu.json");
const CODE = JSON.parse(readFileSync(CONFIG_PATH, "utf8")).content;
const ARTICLE = {
  id: 0,
  date: "2026-12-22",
  publishedAt: "2026-12-22T11:11:37+08:00",
  category: "llm",
  image: "https://images.example.com/a.jpg",
  en: { title: "Model X", excerpt: "A new model.", content: "Details here." },
  zh: { title: "模型 X", excerpt: "新模型。", content: "详情。" },
};

describe("Baidu verification code validation", () => {
  it("accepts and trims real-looking verification codes", () => {
    expect(normalizeVerification(`  ${CODE}  `)).toBe(CODE);
    expect(normalizeVerification("a1B2c3D4e5F6g7H8")).toBe("a1B2c3D4e5F6g7H8");
  });

  it("rejects empty, too short, placeholder and injection strings", () => {
    for (const bad of [
      "", "   ", null, undefined, "abc123", "a".repeat(65),
      "YOUR_CODE", "REPLACE_ME", "TODO", "codeva-xxxxxxxxxx",
      'codeva-y0mWMrvW4B" /><script>alert(1)</script>',
      "<script>alert(1)</script>",
    ]) {
      expect(normalizeVerification(bad)).toBe("");
    }
  });
});

describe("loadBaiduConfig", () => {
  it("reads code from baidu.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "baidu-cfg-"));
    try {
      const p = join(dir, "baidu.json");
      writeFileSync(p, JSON.stringify({ content: CODE, enabled: true }));
      expect(loadBaiduConfig({ configPath: p, env: {} })).toEqual({ content: CODE, enabled: true });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("lets env override the file and honors BAIDU_VERIFICATION_ENABLED=false", () => {
    const dir = mkdtempSync(join(tmpdir(), "baidu-cfg-"));
    try {
      const p = join(dir, "baidu.json");
      writeFileSync(p, JSON.stringify({ content: CODE, enabled: true }));
      expect(loadBaiduConfig({ configPath: p, env: { BAIDU_SITE_VERIFICATION: "otherCode_123" } }).content)
        .toBe("otherCode_123");
      expect(loadBaiduConfig({ configPath: p, env: { BAIDU_VERIFICATION_ENABLED: "false" } }).content)
        .toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never throws on invalid JSON or missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "baidu-cfg-"));
    try {
      const p = join(dir, "baidu.json");
      writeFileSync(p, "{broken json");
      expect(loadBaiduConfig({ configPath: p, env: {} }).content).toBe("");
      expect(loadBaiduConfig({ configPath: join(dir, "missing.json"), env: {} }).content).toBe("");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("renderBaiduMeta", () => {
  it("returns empty string when disabled or invalid", () => {
    expect(renderBaiduMeta({})).toBe("");
    expect(renderBaiduMeta({ content: "YOUR_CODE" })).toBe("");
  });

  it("emits the exact official HTML tag verification meta", () => {
    expect(renderBaiduMeta({ content: CODE }))
      .toBe(`<meta name="baidu-site-verification" content="${CODE}" />`);
  });
});

describe("site-wide injection points", () => {
  it("index.html carries the Baidu marker block with the configured code", () => {
    const html = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../index.html"), "utf8");
    expect(html).toContain(BAIDU_START);
    expect(html).toContain(BAIDU_END);
    expect(html).toContain(`<meta name="baidu-site-verification" content="${CODE}" />`);
    expect(html.match(/name="baidu-site-verification"/g)).toHaveLength(1);
  });

  it("injects the verification meta into standalone article and archive pages", () => {
    const article = renderArticlePage(ARTICLE, { baiduVerification: CODE });
    const archive = renderArchivePage("2026-12-22", [ARTICLE], { baiduVerification: CODE });
    expect(article).toContain(`<meta name="baidu-site-verification" content="${CODE}" />`);
    expect(archive).toContain(`<meta name="baidu-site-verification" content="${CODE}" />`);
    expect(renderArticlePage(ARTICLE, { baiduVerification: "" })).not.toContain("baidu-site-verification");
    expect(headMeta({ title: "T", description: "D", canonical: "https://example.org/" }))
      .not.toContain("baidu-site-verification");
  });

  it("is covered by homepage SEO monitoring", () => {
    const html = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../index.html"), "utf8");
    expect(evaluateHomepage(html).checks.find((c) => c.name === "Baidu site verification").pass).toBe(true);
  });
});
