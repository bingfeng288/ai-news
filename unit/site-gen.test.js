import { describe, it, expect } from "vitest";
import {
  articleUrl,
  archiveUrl,
  jsonLd,
  headMeta,
  renderArticlePage,
  renderArchivePage,
  renderHomePrerender,
  renderRobotsTxt,
  renderSitemapXml,
  renderFeedXml,
  renderLlmsTxt,
  renderLlmsFullTxt,
} from "../scripts/lib/site-gen.mjs";
import { buildSite } from "../scripts/build-site.mjs";

const SITE = "https://example.org";
const ARTICLE = {
  id: 3,
  date: "2026-12-22",
  publishedAt: "2026-12-22T11:11:37+08:00",
  category: "llm",
  image: "https://images.example.com/a.jpg",
  en: { title: "Model X <Launch>", excerpt: "A **bold** new model.", content: "**Release:** Details here.\n\n- Point one\n- Point two" },
  zh: { title: "模型 X 发布", excerpt: "全新模型发布。", content: "**发布：** 详情如下。\n\n- 要点一" },
};

describe("URLs and JSON-LD", () => {
  it("builds stable article and archive URLs", () => {
    expect(articleUrl(ARTICLE, SITE)).toBe("https://example.org/articles/2026-12-22/3.html");
    expect(archiveUrl("2026-12-22", SITE)).toBe("https://example.org/archive/2026-12-22.html");
  });
  it("escapes '<' in JSON-LD to prevent script breakout", () => {
    expect(jsonLd({ x: "</script><script>alert(1)</script>" })).not.toContain("</script>");
    expect(jsonLd({ x: 1 })).toBe('{"x":1}');
  });
  it("emits canonical, hreflang, OG and RSS alternate", () => {
    const head = headMeta({ title: "T & U", description: "desc", canonical: `${SITE}/`, siteUrl: SITE });
    expect(head).toContain('<link rel="canonical" href="https://example.org/" />');
    expect(head).toContain('hreflang="zh" href="https://example.org/?lang=zh"');
    expect(head).toContain('property="og:title" content="T &amp; U"');
    expect(head).toContain('/feed.xml');
    expect(head).not.toContain('<meta charset'); // already present in static shell
  });
});

describe("Static pages", () => {
  it("renders bilingual article page with NewsArticle + BreadcrumbList JSON-LD", () => {
    const html = renderArticlePage(ARTICLE, { siteUrl: SITE, related: [ARTICLE] });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Model X &lt;Launch&gt;");
    expect(html).toContain("模型 X 发布");
    expect(html).toContain("<strong>Release:</strong>");
    expect(html).toContain('"@type":"NewsArticle"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('datetime="2026-12-22T11:11:37+08:00"');
    expect(html).toContain('hreflang="zh" href="https://example.org/articles/2026-12-22/3.html?lang=zh"');
    expect(html).toContain('id="social-widget" data-social-article-key="2026-12-22/3"');
    expect(html).toContain('src="https://example.org/js/modules/social-widget.js"');
    expect(html).toContain('src="https://example.org/js/public-config.js"');
  });
  it("renders archive page with ItemList links", () => {
    const html = renderArchivePage("2026-12-22", [ARTICLE], { siteUrl: SITE });
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain("https://example.org/articles/2026-12-22/3.html");
  });
  it("pre-renders crawlable links on homepage", () => {
    const prerender = renderHomePrerender({ featured: ARTICLE, articles: [ARTICLE] }, { siteUrl: SITE });
    expect(prerender.heroHtml).toContain('href="https://example.org/articles/2026-12-22/3.html"');
    expect(prerender.gridHtml).toContain('href="https://example.org/articles/2026-12-22/3.html"');
    expect(prerender.catHtml).toContain("Large Language Models");
  });
});

describe("SEO/GEO endpoints", () => {
  it("robots.txt welcomes AI crawlers and declares sitemap", () => {
    const txt = renderRobotsTxt(SITE);
    expect(txt).toContain("User-agent: GPTBot");
    expect(txt).toContain("User-agent: ClaudeBot");
    expect(txt).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(txt).toContain("Disallow: /api/");
  });
  it("sitemap.xml contains homepage, archive and article URLs", () => {
    const xml = renderSitemapXml([{ date: "2026-12-22", articles: [ARTICLE] }], { siteUrl: SITE });
    expect(xml).toContain("<urlset");
    expect(xml).toContain(`<loc>${SITE}/</loc>`);
    expect(xml).toContain(`<loc>${SITE}/archive/2026-12-22.html</loc>`);
    expect(xml).toContain(`<loc>${SITE}/articles/2026-12-22/3.html</loc>`);
  });
  it("feed.xml is valid RSS structure with deterministic lastBuildDate", () => {
    const xml = renderFeedXml({ featured: ARTICLE, articles: [ARTICLE] }, { siteUrl: SITE });
    expect(xml).toContain("<rss version=\"2.0\"");
    expect(xml).toContain("<lastBuildDate>Tue, 22 Dec 2026 03:11:37 GMT</lastBuildDate>");
    expect(xml).toContain(articleUrl(ARTICLE, SITE));
  });
  it("llms.txt / llms-full.txt provide GEO entry points and bilingual index", () => {
    const editions = [{ date: "2026-12-22", articles: [ARTICLE] }];
    const short = renderLlmsTxt(editions, { siteUrl: SITE });
    const full = renderLlmsFullTxt(editions, { siteUrl: SITE });
    expect(short).toContain("# AI News");
    expect(short).toContain(`${SITE}/llms-full.txt`);
    expect(short).toContain("All 1 edition index");
    expect(full).toContain("Model X <Launch>");
    expect(full).toContain("模型 X 发布");
  });
});

describe("buildSite integration", () => {
  it("marks index.html with SEO blocks and is idempotent in check mode", () => {
    const first = buildSite({ siteUrl: "https://news.one-person-testing.top" });
    expect(first.editions).toBeGreaterThan(0);
    expect(first.totalFiles).toBeGreaterThan(900);
    expect(first.staleOrMissing).toBe(0);
    const second = buildSite({ siteUrl: "https://news.one-person-testing.top", checkOnly: true });
    expect(second.staleOrMissing).toBe(0);
    expect(second.staleFiles).toEqual([]);
  });
  it("detects intentionally stale/missing artifacts", () => {
    const result = buildSite({ siteUrl: "https://wrong.example", checkOnly: true });
    expect(result.staleOrMissing).toBeGreaterThan(0);
    expect(result.staleFiles).toContain("robots.txt");
  });
});
