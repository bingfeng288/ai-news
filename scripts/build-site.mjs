#!/usr/bin/env node
/**
 * Static pre-rendering + SEO/GEO artifact builder.
 *
 * Inputs:  data/news.json, data/archive/index.json, data/archive/<date>.json, index.html
 * Outputs: articles/<date>/<id>.html, archive/<date>.html,
 *          robots.txt, sitemap.xml, feed.xml, llms.txt, llms-full.txt, og-default.svg,
 *          and SEO/prerender blocks inside index.html.
 *
 * Usage:
 *   node scripts/build-site.mjs [--site-url https://news.one-person-testing.top] [--check]
 *
 * --check exits 1 if any required artifact is missing or stale (no writes).
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_SITE_URL,
  articleUrl,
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
} from "./lib/site-gen.mjs";
import {
  CLARITY_START,
  CLARITY_END,
  loadClarityConfig,
  renderClarityScript,
} from "./lib/clarity.mjs";
import {
  GTM_START,
  GTM_END,
  loadGtmConfig,
  renderGtmScript,
} from "./lib/gtm.mjs";
import {
  CLOUDFLARE_START,
  CLOUDFLARE_END,
  loadCloudflareConfig,
  renderCloudflareScript,
} from "./lib/cloudflare.mjs";
import {
  BAIDU_START,
  BAIDU_END,
  loadBaiduConfig,
  normalizeVerification,
  renderBaiduMeta,
} from "./lib/baidu.mjs";
import { computeAssetVersion, versionAssetUrl } from "./lib/asset-version.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const META_START = "<!-- SEO:META:START -->";
export const META_END = "<!-- SEO:META:END -->";
export const JSONLD_START = "<!-- SEO:JSONLD:START -->";
export const JSONLD_END = "<!-- SEO:JSONLD:END -->";
export const PRERENDER_START = "<!-- SEO:PRERENDER:START -->";
export const PRERENDER_END = "<!-- SEO:PRERENDER:END -->";
export { CLARITY_START, CLARITY_END, GTM_START, GTM_END, CLOUDFLARE_START, CLOUDFLARE_END, BAIDU_START, BAIDU_END };

/** Replace the nth (0-based) marker pair without relying on fragile tag matching. */
function replaceNthBlock(html, start, end, replacement, nth = 0) {
  let from = 0;
  for (let i = 0; i <= nth; i++) {
    const s = html.indexOf(start, from);
    if (s === -1) return null;
    const e = html.indexOf(end, s + start.length);
    if (e === -1) return null;
    if (i === nth) {
      if (replacement === "") return html.slice(0, s + start.length) + html.slice(e);
      return html.slice(0, s + start.length) + "\n" + replacement + "\n          " + html.slice(e);
    }
    from = e + end.length;
  }
  return null;
}

function writeIfChanged(path, content) {
  const prev = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (prev === content) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  return true;
}

/** Build all artifacts; returns a summary object. */
export function buildSite({ siteUrl = DEFAULT_SITE_URL, now = new Date(), checkOnly = false, clarityConfig = loadClarityConfig(), gtmConfig = loadGtmConfig(), cloudflareConfig = loadCloudflareConfig(), baiduConfig = loadBaiduConfig() } = {}) {
  const clarityHtml = renderClarityScript(clarityConfig);
  const gtmHtml = renderGtmScript(gtmConfig);
  const cloudflareHtml = renderCloudflareScript(cloudflareConfig);
  const analyticsHtml = [clarityHtml, gtmHtml, cloudflareHtml].filter(Boolean).join("\n");
  const baiduCode = normalizeVerification(baiduConfig.content);
  const baiduHtml = renderBaiduMeta({ content: baiduCode });
  const assetVersion = computeAssetVersion(ROOT);
  const current = JSON.parse(readFileSync(join(ROOT, "data", "news.json"), "utf8"));
  const index = JSON.parse(readFileSync(join(ROOT, "data", "archive", "index.json"), "utf8"));

  const editions = [];
  for (const entry of index) {
    const p = join(ROOT, "data", "archive", `${entry.date}.json`);
    if (!existsSync(p)) continue;
    const data = JSON.parse(readFileSync(p, "utf8"));
    editions.push({
      date: entry.date,
      featured: data.featured,
      articles: [data.featured, ...(data.articles || [])].filter(Boolean),
    });
  }
  if (!editions.some((e) => e.date === current.featured?.date)) {
    editions.unshift({
      date: current.featured?.date,
      featured: current.featured,
      articles: [current.featured, ...(current.articles || [])].filter(Boolean),
    });
    editions.sort((a, b) => b.date.localeCompare(a.date));
  }

  const files = new Map();
  for (const edition of editions) {
    files.set(`archive/${edition.date}.html`, renderArchivePage(edition.date, edition.articles, { siteUrl, analyticsHtml, baiduVerification: baiduCode }));
    for (const article of edition.articles) {
      const related = edition.articles
        .filter((a) => a.category === article.category && a.id !== article.id)
        .slice(0, 3);
      files.set(`articles/${article.date}/${article.id}.html`, renderArticlePage(article, { siteUrl, related, analyticsHtml, baiduVerification: baiduCode, assetVersion }));
    }
  }

  files.set("robots.txt", renderRobotsTxt(siteUrl));
  files.set("sitemap.xml", renderSitemapXml(editions, {
    siteUrl,
    now: new Date(current.featured?.publishedAt || now),
  }));
  files.set("feed.xml", renderFeedXml(current, { siteUrl }));
  files.set("llms.txt", renderLlmsTxt(editions, { siteUrl }));
  files.set("llms-full.txt", renderLlmsFullTxt(editions, { siteUrl }));
  files.set("og-default.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1b2f"/><stop offset="1" stop-color="#12263f"/></linearGradient></defs><rect width="1200" height="630" fill="url(#g)"/><rect x="70" y="70" width="8" height="490" fill="#c9a24b"/><text x="120" y="285" font-family="sans-serif" font-size="88" font-weight="700" fill="#f5f7fb">AI News</text><text x="120" y="370" font-family="sans-serif" font-size="36" fill="#c9a24b">Daily Artificial Intelligence Digest · 每日 AI 新闻</text><text x="120" y="450" font-family="sans-serif" font-size="24" fill="#9fb0c8">${current.featured?.date || ""} · Bilingual EN / 中文 · ${siteUrl}</text></svg>\n`);

  // Index HTML SEO + crawlable pre-render block
  const latestArticles = [current.featured, ...(current.articles || [])].filter(Boolean);
  const meta = headMeta({
    title: "AI News — Daily Artificial Intelligence News & Insights | 每日 AI 新闻",
    description: `Bilingual AI news digest for ${current.featured?.date || "today"}: ${latestArticles.slice(0, 3).map((a) => a.en?.title).filter(Boolean).join(" · ").slice(0, 220)}`,
    canonical: `${siteUrl}/`,
    image: current.featured?.image,
    publishedAt: current.featured?.publishedAt,
    modifiedAt: current.featured?.publishedAt,
    siteUrl,
  });
  const homeJsonLd = jsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: "AI News",
        alternateName: "每日 AI 新闻",
        description: "Bilingual (English/中文) daily artificial intelligence news digest.",
        inLanguage: ["en", "zh"],
        publisher: { "@id": `${siteUrl}/#publisher` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteUrl}/#/history`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "NewsMediaOrganization",
        "@id": `${siteUrl}/#publisher`,
        name: "AI News",
        url: `${siteUrl}/`,
        logo: `${siteUrl}/og-default.svg`,
      },
      {
        "@type": "ItemList",
        name: `AI News ${current.featured?.date || ""} Edition`,
        numberOfItems: latestArticles.length,
        itemListElement: latestArticles.map((a, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: articleUrl(a, siteUrl),
          name: a.en?.title,
        })),
      },
    ],
  });
  const prerender = renderHomePrerender(current, { siteUrl });

  let indexHtml = readFileSync(join(ROOT, "index.html"), "utf8");
  indexHtml = replaceNthBlock(indexHtml, META_START, META_END, `    ${meta}`) ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, JSONLD_START, JSONLD_END, `    <script type="application/ld+json">${homeJsonLd}</script>`) ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, PRERENDER_START, PRERENDER_END, prerender.heroHtml, 0) ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, PRERENDER_START, PRERENDER_END, prerender.gridHtml, 1) ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, PRERENDER_START, PRERENDER_END, prerender.catHtml, 2) ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, CLARITY_START, CLARITY_END, clarityHtml ? `    ${clarityHtml}` : "") ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, GTM_START, GTM_END, gtmHtml ? `    ${gtmHtml}` : "") ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, CLOUDFLARE_START, CLOUDFLARE_END, cloudflareHtml ? `    ${cloudflareHtml}` : "") ?? indexHtml;
  indexHtml = replaceNthBlock(indexHtml, BAIDU_START, BAIDU_END, baiduHtml ? `    ${baiduHtml}` : "") ?? indexHtml;
  indexHtml = indexHtml.replace(
    /(<script\b[^>]*\ssrc=")(js\/[^"?]+\.js)(?:\?[^"]*)?(")/g,
    (_match, prefix, src, suffix) => `${prefix}${versionAssetUrl(src, assetVersion)}${suffix}`
  );
  files.set("index.html", indexHtml);

  let changed = 0;
  const staleFiles = [];
  for (const [relative, content] of files) {
    const full = join(ROOT, relative);
    if (checkOnly) {
      if (!existsSync(full) || readFileSync(full, "utf8") !== content) staleFiles.push(relative);
    } else if (writeIfChanged(full, content)) {
      changed++;
    }
  }
  const missing = staleFiles.length;

  return {
    editions: editions.length,
    articlePages: editions.reduce((n, e) => n + e.articles.length, 0),
    totalFiles: files.size,
    changed,
    staleOrMissing: missing,
    staleFiles,
    checkOnly,
    clarity: clarityConfig.projectId || "disabled",
    gtm: gtmConfig.containerId || "disabled",
    cloudflare: cloudflareConfig.token ? "enabled" : "disabled",
    baidu: baiduCode || "disabled",
    assetVersion,
  };
}

export function main(argv = process.argv.slice(2)) {
  let siteUrl = process.env.SITE_URL || DEFAULT_SITE_URL;
  let checkOnly = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--site-url" && argv[i + 1]) siteUrl = argv[++i];
    else if (argv[i] === "--check") checkOnly = true;
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log("Usage: node scripts/build-site.mjs [--site-url URL] [--check]");
      process.exit(0);
    }
  }
  const summary = buildSite({ siteUrl, checkOnly });
  if (checkOnly) {
    console.log(`[build-site] check: editions=${summary.editions} pages=${summary.articlePages} staleOrMissing=${summary.staleOrMissing}`);
    if (summary.staleFiles.length) console.log(`[build-site] stale: ${summary.staleFiles.slice(0, 10).join(", ")}`);
    return summary;
  }
  console.log(`[build-site] editions=${summary.editions} articlePages=${summary.articlePages} files=${summary.totalFiles} changed=${summary.changed} clarity=${summary.clarity} gtm=${summary.gtm} cloudflare=${summary.cloudflare} baidu=${summary.baidu} assets=${summary.assetVersion}`);
  return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = main();
  if (result.checkOnly && result.staleOrMissing > 0) process.exit(1);
}
