import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  extractJsonLd,
  jsonLdTypes,
  evaluateHomepage,
  evaluateArticlePage,
  evaluateFreshness,
  summarize,
} from "../scripts/lib/monitor.mjs";
import { buildSite } from "../scripts/build-site.mjs";

const SITE = "https://news.one-person-testing.top";

describe("JSON-LD helpers", () => {
  it("extracts valid blocks and ignores malformed ones", () => {
    const html = `<script type="application/ld+json">{"@type":"WebSite"}</script>
      <script type="application/ld+json">{broken</script>`;
    expect(extractJsonLd(html)).toHaveLength(1);
    expect(jsonLdTypes(extractJsonLd(html))).toEqual(["WebSite"]);
  });
  it("flattens @graph nodes", () => {
    expect(jsonLdTypes([{ "@graph": [{ "@type": "WebSite" }, { "@type": ["NewsArticle", "Article"] }] }]))
      .toEqual(["WebSite", "NewsArticle", "Article"]);
  });
});

describe("evaluateHomepage", () => {
  it("passes against real generated homepage", () => {
    buildSite({ siteUrl: SITE });
    const html = readFileSync("index.html", "utf8");
    const result = evaluateHomepage(html, { expectedTitle: "", expectedDate: "2026-12-22", siteUrl: SITE });
    expect(result.pass).toBe(true);
    expect(result.checks.every((c) => c.pass)).toBe(true);
  });
  it("fails when SEO tags are missing", () => {
    const result = evaluateHomepage("<!DOCTYPE html><html><head><title>x</title></head></html>");
    expect(result.pass).toBe(false);
    expect(result.checks.find((c) => c.name === "JSON-LD valid").pass).toBe(false);
    expect(result.checks.find((c) => c.name === "prerendered articles").pass).toBe(false);
  });
});

describe("evaluateArticlePage", () => {
  it("requires NewsArticle, BreadcrumbList, bilingual body and time", () => {
    const html = readFileSync("articles/2026-12-22/0.html", "utf8");
    expect(evaluateArticlePage(html).pass).toBe(true);
    expect(evaluateArticlePage("<html></html>").pass).toBe(false);
  });
});

describe("evaluateFreshness", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it("passes for a recently published edition", () => {
    const r = evaluateFreshness({ featured: { publishedAt: "2026-12-22T03:00:00Z" } }, { now });
    expect(r.pass).toBe(true);
    expect(r.ageHours).toBe(9);
  });
  it("fails when older than maxAgeHours", () => {
    const r = evaluateFreshness({ featured: { publishedAt: "2026-12-20T03:00:00Z" } }, { now, maxAgeHours: 26 });
    expect(r.pass).toBe(false);
    expect(r.ageHours).toBe(57);
  });
  it("fails safely on missing or invalid timestamp", () => {
    expect(evaluateFreshness({}, { now }).pass).toBe(false);
    expect(evaluateFreshness({ featured: { publishedAt: "bad" } }, { now }).pass).toBe(false);
  });
});

describe("summarize", () => {
  it("counts failed checks and lists names", () => {
    const s = summarize([{ name: "a", pass: true }, { name: "b", pass: false }, { name: "c", pass: false }]);
    expect(s).toEqual({ pass: false, total: 3, passed: 1, failed: 2, failedNames: ["b", "c"] });
  });
});
