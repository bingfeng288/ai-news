import { describe, it, expect } from "vitest";
import {
  normalizeQuery,
  matchesSearch,
  filterArticles,
  clampFontScale,
  readingProgress,
  buildArticleToc,
} from "../js/modules/search-utils.js";
import { icon, ICON_PATHS, CATEGORY_ICONS } from "../js/modules/icons.js";

const ARTICLES = [
  { id: 0, category: "llm", date: "2026-12-22", en: { title: "Claude Opus Release", excerpt: "New benchmark" }, zh: { title: "克劳德发布", excerpt: "新基准" } },
  { id: 1, category: "policy", date: "2026-12-22", en: { title: "Chip Export Rules", excerpt: "House vote" }, zh: { title: "芯片出口规则", excerpt: "众议院表决" } },
  { id: 2, category: "llm", date: "2026-12-21", en: { title: "GPT Model Update", excerpt: "Agent preview" }, zh: { title: "模型更新", excerpt: "智能体预览" } },
];

describe("search helpers", () => {
  it("normalizes query safely", () => {
    expect(normalizeQuery("  Claude  ")).toBe("claude");
    expect(normalizeQuery(null)).toBe("");
    expect(normalizeQuery(123)).toBe("123");
  });

  it("matches both languages and category", () => {
    expect(matchesSearch(ARTICLES[0], "claude", "en")).toBe(true);
    expect(matchesSearch(ARTICLES[0], "克劳德", "zh")).toBe(true);
    expect(matchesSearch(ARTICLES[0], "LLM", "en")).toBe(true);
    expect(matchesSearch(ARTICLES[0], "not-present", "en")).toBe(false);
    expect(matchesSearch(ARTICLES[0], "", "en")).toBe(true);
    expect(matchesSearch(null, "claude")).toBe(true);
  });

  it("combines query, category and date filters", () => {
    expect(filterArticles(ARTICLES, { query: "model", lang: "en" }).map((a) => a.id)).toEqual([2]);
    expect(filterArticles(ARTICLES, { category: "llm" }).map((a) => a.id)).toEqual([0, 2]);
    expect(filterArticles(ARTICLES, { date: "2026-12-22" }).map((a) => a.id)).toEqual([0, 1]);
    expect(filterArticles(ARTICLES, { category: "llm", date: "2026-12-22", query: "claude" }).map((a) => a.id)).toEqual([0]);
    expect(filterArticles(null, {})).toEqual([]);
  });
});

describe("reader helpers", () => {
  it("clamps font scale to 0.85..1.3 and rounds", () => {
    expect(clampFontScale(1)).toBe(1);
    expect(clampFontScale(0.1)).toBe(0.85);
    expect(clampFontScale(9)).toBe(1.3);
    expect(clampFontScale(1.046)).toBe(1.05);
    expect(clampFontScale("nope")).toBe(1);
    expect(clampFontScale(undefined)).toBe(1);
  });

  it("computes reading progress with zero-division guard", () => {
    expect(readingProgress(0, 1000, 800)).toBe(0);
    expect(readingProgress(100, 1000, 800)).toBe(50);
    expect(readingProgress(200, 1000, 800)).toBe(100);
    expect(readingProgress(999, 1000, 800)).toBe(100);
    expect(readingProgress(50, 800, 800)).toBe(0);
    expect(readingProgress(-10, 1000, 800)).toBe(0);
  });

  it("builds anchored TOC from emphasized paragraphs only", () => {
    const html = "<p><strong>Release:</strong> details</p><p>plain paragraph</p><p><strong>Benchmarks：</strong>numbers</p>";
    const { html: out, items } = buildArticleToc(html);
    expect(items).toEqual([
      { id: "article-section-1", label: "Release" },
      { id: "article-section-2", label: "Benchmarks" },
    ]);
    expect(out).toContain('id="article-section-1"');
    expect(out).toContain('id="article-section-2"');
    expect(out).toContain("<p>plain paragraph</p>");
  });

  it("respects TOC limit and handles empty input", () => {
    const html = "<p><strong>A：</strong>x</p><p><strong>B：</strong>x</p><p><strong>C：</strong>x</p>";
    expect(buildArticleToc(html, 2).items).toHaveLength(2);
    expect(buildArticleToc("").items).toEqual([]);
    expect(buildArticleToc(null).html).toBe("");
  });
});

describe("icon system", () => {
  it("renders consistent 24px stroked SVG with accessible label", () => {
    const svg = icon("search", { size: 18, label: "Search" });
    expect(svg).toContain('width="18" height="18" viewBox="0 0 24 24"');
    expect(svg).toContain('stroke-width="1.75"');
    expect(svg).toContain('aria-label="Search"');
  });

  it("falls back safely for unknown names and maps all categories", () => {
    expect(icon("unknown")).toContain(ICON_PATHS.tag);
    for (const name of Object.values(CATEGORY_ICONS)) {
      expect(ICON_PATHS[name]).toBeTruthy();
    }
    expect(Object.keys(CATEGORY_ICONS)).toHaveLength(10);
  });
});
