import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import {
  extractJsonLd,
  jsonLdTypes,
  evaluateHomepage,
  evaluateArticlePage,
  evaluateFreshness,
  shouldRetry,
  summarize,
} from "../scripts/lib/monitor.mjs";
import { buildSite } from "../scripts/build-site.mjs";
import { monitorSite } from "../scripts/monitor-site.mjs";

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
    const latest = JSON.parse(readFileSync("data/news.json", "utf8"));
    const expectedDate = latest.featured?.date || Object.keys(latest).sort().at(-1);
    const result = evaluateHomepage(html, { expectedTitle: "", expectedDate, siteUrl: SITE });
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

describe("shouldRetry", () => {
  it("retries timeouts, network errors and 5xx", () => {
    expect(shouldRetry({ error: "timeout >10000ms", status: 0 })).toBe(true);
    expect(shouldRetry({ error: "fetch failed", status: 0 })).toBe(true);
    expect(shouldRetry({ status: 502, error: null })).toBe(true);
    expect(shouldRetry({ status: 503, error: null })).toBe(true);
  });
  it("does not retry success or 4xx", () => {
    expect(shouldRetry({ status: 200, error: null })).toBe(false);
    expect(shouldRetry({ status: 404, error: null })).toBe(false);
    expect(shouldRetry({})).toBe(false);
  });
});

describe("transient failure retry", () => {
  it("recovers on second attempt when first request returns 503", async () => {
    const hits = new Map();
    const server = createServer((req, res) => {
      const n = (hits.get(req.url) || 0) + 1;
      hits.set(req.url, n);
      if (req.url === "/llms-full.txt" && n === 1) {
        res.writeHead(503);
        res.end("temporarily unavailable");
      } else {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("Full Article Index");
      }
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    try {
      const report = await monitorSite({
        siteUrl: `http://127.0.0.1:${port}`,
        timeoutMs: 2000,
        maxAgeHours: 26,
        expectedCanonical: `http://127.0.0.1:${port}`,
      });
      const ep = report.results.find((r) => r.name === "GET /llms-full.txt");
      expect(ep.pass).toBe(true);
      expect(ep.status).toBe(200);
      expect(hits.get("/llms-full.txt")).toBe(2);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});

describe("summarize", () => {
  it("counts failed checks and lists names", () => {
    const s = summarize([{ name: "a", pass: true }, { name: "b", pass: false }, { name: "c", pass: false }]);
    expect(s).toEqual({ pass: false, total: 3, passed: 1, failed: 2, failedNames: ["b", "c"] });
  });
});
