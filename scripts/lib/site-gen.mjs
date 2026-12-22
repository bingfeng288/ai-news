// ===== Static pre-rendering, SEO & GEO generators =====
// Pure functions: produce deterministic HTML/XML/TXT from news editions.

import { escapeHtml, buildContentHtml, estimateReadTime, localized } from "../../js/utils.js";

export const DEFAULT_SITE_URL = "https://news.one-person-testing.top";

export const CATEGORY_LABELS = {
  llm: { en: "Large Language Models", zh: "大语言模型" },
  cv: { en: "Computer Vision", zh: "计算机视觉" },
  robotics: { en: "Robotics", zh: "机器人" },
  ethics: { en: "AI Ethics & Safety", zh: "AI 伦理与安全" },
  healthcare: { en: "AI in Healthcare", zh: "医疗 AI" },
  research: { en: "Research", zh: "前沿研究" },
  business: { en: "Business", zh: "产业与商业" },
  infra: { en: "Infrastructure", zh: "基础设施" },
  policy: { en: "Policy & Regulation", zh: "政策与监管" },
};

export function categoryLabel(category, lang = "en") {
  return CATEGORY_LABELS[category]?.[lang] || CATEGORY_LABELS[category]?.en || category || "AI";
}

export function articleUrl(article, siteUrl = DEFAULT_SITE_URL) {
  return `${siteUrl}/articles/${article.date}/${article.id}.html`;
}

export function archiveUrl(date, siteUrl = DEFAULT_SITE_URL) {
  return `${siteUrl}/archive/${date}.html`;
}

/** JSON-LD safe embed: never allow literal "</script>" inside a script tag. */
export function jsonLd(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Common <head> meta tags (SEO + Open Graph + Twitter + hreflang). */
export function headMeta({
  title,
  description,
  canonical,
  image,
  publishedAt,
  modifiedAt,
  type = "website",
  siteUrl = DEFAULT_SITE_URL,
}) {
  const img = image || `${siteUrl}/og-default.svg`;
  const enUrl = canonical.includes("?") ? `${canonical}&lang=en` : `${canonical}?lang=en`;
  const zhUrl = canonical.includes("?") ? `${canonical}&lang=zh` : `${canonical}?lang=zh`;
  return `  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="theme-color" content="#0b1b2f" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}" />
  <link rel="alternate" hreflang="zh" href="${escapeHtml(zhUrl)}" />
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonical)}" />
  <link rel="alternate" type="application/rss+xml" title="AI News RSS" href="${escapeHtml(siteUrl)}/feed.xml" />
  <meta property="og:type" content="${escapeHtml(type)}" />
  <meta property="og:site_name" content="AI News" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:image" content="${escapeHtml(img)}" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:locale:alternate" content="zh_CN" />
  ${publishedAt ? `<meta property="article:published_time" content="${escapeHtml(publishedAt)}" />` : ""}
  ${modifiedAt ? `<meta property="article:modified_time" content="${escapeHtml(modifiedAt)}" />` : ""}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(img)}" />`;
}

function staticPageShell({ head, body, bodyClass = "", analyticsHtml = "" }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
${head}
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E%F0%9F%A4%96%3C/text%3E%3C/svg%3E" />${analyticsHtml ? `\n${analyticsHtml}` : ""}
  <style>
    :root { --navy:#0b1b2f; --card:#12263f; --gold:#c9a24b; --text:#e8eef7; --muted:#9fb0c8; --bg:#f5f7fb; --light-text:#16253b; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC",sans-serif; background:var(--bg); color:var(--light-text); line-height:1.7; }
    a { color:#0b4fa0; }
    header { background:var(--navy); color:var(--text); padding:18px 24px; border-bottom:3px solid var(--gold); }
    header .wrap, main.wrap, footer .wrap { max-width:880px; margin:0 auto; }
    header a { color:var(--text); text-decoration:none; font-weight:700; }
    .brand { display:flex; align-items:center; gap:10px; font-size:19px; }
    .brand::before { content:"◆"; color:var(--gold); }
    main.wrap { padding:28px 24px 60px; }
    .crumb { font-size:13px; color:#61748f; margin-bottom:18px; }
    .tag { display:inline-block; background:rgba(201,162,75,.16); color:#8a6820; border-left:3px solid var(--gold); padding:3px 10px; font-size:12px; font-weight:600; margin-bottom:12px; }
    h1 { font-size:30px; line-height:1.32; color:var(--navy); margin:0 0 12px; }
    h2 { font-size:20px; color:var(--navy); border-left:4px solid var(--gold); padding-left:12px; margin:34px 0 12px; }
    .meta { display:flex; flex-wrap:wrap; gap:16px; color:#61748f; font-size:13px; margin-bottom:20px; }
    figure { margin:0 0 24px; }
    figure img { width:100%; max-height:420px; object-fit:cover; border-radius:10px; }
    figcaption { font-size:12px; color:#7a8aa3; margin-top:6px; }
    .lead { font-size:17px; color:#35496a; background:#fff; border-left:4px solid var(--gold); padding:14px 18px; border-radius:6px; }
    .body p { margin:0 0 14px; }
    .body ul { padding-left:22px; }
    .edition-list, .related { list-style:none; padding:0; }
    .edition-list li, .related li { background:#fff; border:1px solid #e3e9f2; border-radius:8px; padding:14px 18px; margin-bottom:10px; }
    .edition-list a, .related a { font-weight:600; text-decoration:none; }
    footer { background:var(--navy); color:var(--muted); padding:24px; font-size:13px; }
    @media (max-width:600px) { h1{font-size:23px;} main.wrap{padding:20px 16px 44px;} }
    [hidden] { display:none !important; }
  </style>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
${body}
</body>
</html>
`;
}

/** Full standalone article page (bilingual, indexable, with NewsArticle + BreadcrumbList JSON-LD). */
export function renderArticlePage(article, { siteUrl = DEFAULT_SITE_URL, related = [], analyticsHtml = "" } = {}) {
  const en = localized(article, "en");
  const zh = localized(article, "zh");
  const canonical = articleUrl(article, siteUrl);
  const pub = article.publishedAt || `${article.date}T00:00:00+08:00`;
  const readMins = estimateReadTime(en.content);
  const catEn = categoryLabel(article.category, "en");
  const catZh = categoryLabel(article.category, "zh");
  const head = [
    headMeta({
      title: `${en.title} | AI News`,
      description: en.excerpt,
      canonical,
      image: article.image,
      publishedAt: pub,
      modifiedAt: pub,
      type: "article",
      siteUrl,
    }),
    `  <script type="application/ld+json">${jsonLd({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "NewsArticle",
          "@id": `${canonical}#article`,
          headline: en.title,
          alternativeHeadline: zh.title,
          description: en.excerpt,
          image: [article.image],
          datePublished: pub,
          dateModified: pub,
          articleSection: catEn,
          keywords: ["AI", "artificial intelligence", catEn, catZh],
          inLanguage: ["en", "zh"],
          author: { "@type": "Organization", name: "AI News", url: siteUrl },
          publisher: { "@type": "NewsMediaOrganization", name: "AI News", url: siteUrl },
          mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
          isAccessibleForFree: true,
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
            { "@type": "ListItem", position: 2, name: catEn, item: `${siteUrl}/#categories` },
            { "@type": "ListItem", position: 3, name: en.title, item: canonical },
          ],
        },
      ],
    })}</script>`,
  ].join("\n");

  const relatedHtml = related.length
    ? `<section class="related" aria-label="Related articles"><h2>${escapeHtml(catEn)} · More</h2><ul>${related
        .map((r) => `<li><a href="${escapeHtml(articleUrl(r, siteUrl))}">${escapeHtml(localized(r, "en").title)}</a><div class="crumb">${escapeHtml(r.date)}</div></li>`)
        .join("")}</ul></section>`
    : "";

  const body = `<header><div class="wrap"><a class="brand" href="${escapeHtml(siteUrl)}/">AI News</a></div></header>
<main class="wrap">
  <nav class="crumb" aria-label="Breadcrumb"><a href="${escapeHtml(siteUrl)}/">Home</a> › <a href="${escapeHtml(archiveUrl(article.date, siteUrl))}">${escapeHtml(article.date)} Edition</a> › ${escapeHtml(catEn)}</nav>
  <article itemscope itemtype="https://schema.org/NewsArticle">
    <span class="tag">${escapeHtml(catEn)} / ${escapeHtml(catZh)}</span>
    <h1 itemprop="headline">${escapeHtml(en.title)}</h1>
    <div class="meta">
      <time datetime="${escapeHtml(pub)}" itemprop="datePublished">${escapeHtml(article.date)}</time>
      <span>${readMins} min read / 约 ${readMins} 分钟阅读</span>
      <span>Source: AI News Editorial</span>
    </div>
    <figure><img src="${escapeHtml(article.image)}" alt="${escapeHtml(en.title)}" loading="eager" itemprop="image" /><figcaption>${escapeHtml(catEn)} · ${escapeHtml(article.date)}</figcaption></figure>
    <p class="lead" itemprop="description">${escapeHtml(en.excerpt)}</p>
    <section class="body lang-en" lang="en" itemprop="articleBody">
      <h2>English</h2>
      ${buildContentHtml(en.content)}
    </section>
    <section class="body lang-zh" lang="zh">
      <h2>中文译文</h2>
      <p class="lead">${escapeHtml(zh.excerpt)}</p>
      ${buildContentHtml(zh.content)}
    </section>
  </article>
  ${relatedHtml}
  <p class="crumb"><a href="${escapeHtml(archiveUrl(article.date, siteUrl))}">← ${escapeHtml(article.date)} 全部文章 / All articles</a> · <a href="${escapeHtml(siteUrl)}/">返回首页 / Back to Home</a></p>
</main>
<footer><div class="wrap">© 2026 AI News · <a href="${escapeHtml(siteUrl)}/llms.txt" style="color:var(--gold)">llms.txt</a> · <a href="${escapeHtml(siteUrl)}/sitemap.xml" style="color:var(--gold)">sitemap.xml</a></div></footer>
<script>(function(){var l=new URLSearchParams(location.search).get('lang');if(l==='en'||l==='zh'){document.querySelectorAll('.lang-'+l).forEach(function(n){n.hidden=true;});}})();</script>`;

  return staticPageShell({ head, body, analyticsHtml });
}

/** Edition archive page listing every article with indexable links. */
export function renderArchivePage(date, articles, { siteUrl = DEFAULT_SITE_URL, analyticsHtml = "" } = {}) {
  const canonical = archiveUrl(date, siteUrl);
  const items = articles.filter(Boolean);
  const head = [
    headMeta({
      title: `AI News — ${date} Edition | 每日 AI 新闻`,
      description: `All AI news articles published on ${date}, in English and Chinese. ${date} 每日人工智能新闻全部文章。`,
      canonical,
      image: items[0]?.image,
      publishedAt: items[0]?.publishedAt,
      siteUrl,
    }),
    `  <script type="application/ld+json">${jsonLd({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `AI News ${date} Edition`,
      numberOfItems: items.length,
      itemListElement: items.map((a, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: articleUrl(a, siteUrl),
        name: localized(a, "en").title,
      })),
    })}</script>`,
  ].join("\n");

  const body = `<header><div class="wrap"><a class="brand" href="${escapeHtml(siteUrl)}/">AI News</a></div></header>
<main class="wrap">
  <nav class="crumb"><a href="${escapeHtml(siteUrl)}/">Home</a> › ${escapeHtml(date)} Edition</nav>
  <h1>${escapeHtml(date)} Edition · 当日全部 AI 新闻</h1>
  <p class="lead">${items.length} articles in English and Chinese, originally published ${escapeHtml(date)}.</p>
  <ul class="edition-list">${items
    .map((a) => {
      const en = localized(a, "en");
      const zh = localized(a, "zh");
      return `<li><span class="tag">${escapeHtml(categoryLabel(a.category, "en"))}</span><br/><a href="${escapeHtml(articleUrl(a, siteUrl))}">${escapeHtml(en.title)}</a><div class="crumb">${escapeHtml(zh.title)}</div><p>${escapeHtml(en.excerpt)}</p></li>`;
    })
    .join("")}</ul>
  <p class="crumb"><a href="${escapeHtml(siteUrl)}/archive/index.json">Machine-readable edition index (JSON)</a> · <a href="${escapeHtml(siteUrl)}/">Back to Home</a></p>
</main>
<footer><div class="wrap">© 2026 AI News · <a href="${escapeHtml(siteUrl)}/sitemap.xml" style="color:var(--gold)">sitemap.xml</a></div></footer>`;

  return staticPageShell({ head, body, analyticsHtml });
}

/** Pre-rendered crawlable content injected into index.html containers. */
export function renderHomePrerender(edition, { siteUrl = DEFAULT_SITE_URL } = {}) {
  const all = [edition.featured, ...(edition.articles || [])].filter(Boolean);
  const hero = edition.featured;
  const heroHtml = hero
    ? `<div class="hero-card" tabindex="0" role="link" aria-label="${escapeHtml(localized(hero, "en").title)}"><img src="${escapeHtml(hero.image)}" alt="${escapeHtml(localized(hero, "en").title)}" class="hero-image" loading="eager" /><div class="hero-overlay"><span class="hero-badge">Featured</span><h1 class="hero-title"><a href="${escapeHtml(articleUrl(hero, siteUrl))}" style="color:inherit;text-decoration:none">${escapeHtml(localized(hero, "en").title)}</a></h1><p class="hero-excerpt">${escapeHtml(localized(hero, "en").excerpt)}</p><div class="hero-meta"><span>${estimateReadTime(localized(hero, "en").content)} min read</span><span>${escapeHtml(hero.date)}</span></div></div></div>`
    : "";
  const gridHtml = (edition.articles || [])
    .map((a) => {
      const en = localized(a, "en");
      return `<article class="news-card"><div class="card-image-wrapper"><img src="${escapeHtml(a.image)}" alt="${escapeHtml(en.title)}" class="card-image" loading="lazy" /><span class="card-category">${escapeHtml(categoryLabel(a.category, "en"))}</span></div><div class="card-content"><h3 class="card-title"><a href="${escapeHtml(articleUrl(a, siteUrl))}">${escapeHtml(en.title)}</a></h3><p class="card-excerpt">${escapeHtml(en.excerpt)}</p><div class="card-meta"><span>${estimateReadTime(en.content)} min read</span><span>${escapeHtml(a.date)}</span></div></div></article>`;
    })
    .join("");
  const counts = all.reduce((m, a) => ((m[a.category] = (m[a.category] || 0) + 1), m), {});
  const catHtml = Object.entries(counts)
    .map(([k, n]) => `<span class="category-card"><span>${escapeHtml(categoryLabel(k, "en"))}</span> <span>${n}</span></span>`)
    .join("");
  return { heroHtml, gridHtml, catHtml };
}

export function renderRobotsTxt(siteUrl = DEFAULT_SITE_URL) {
  return `# AI News — crawler policy
User-agent: *
Allow: /
Disallow: /api/
Disallow: /tests/
Disallow: /unit/
Disallow: /scripts/
Disallow: /testing/
Crawl-delay: 1

# Explicitly welcome AI search / answer-engine crawlers
User-agent: GPTBot
Allow: /
Crawl-delay: 1

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /
Crawl-delay: 1

User-agent: Claude-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Bytespider
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`;
}

export function renderSitemapXml(editions, { siteUrl = DEFAULT_SITE_URL, now = new Date() } = {}) {
  const today = now.toISOString().slice(0, 10);
  const urls = [{ loc: `${siteUrl}/`, lastmod: today, changefreq: "daily", priority: "1.0" }];
  for (const { date, articles } of editions) {
    urls.push({ loc: archiveUrl(date, siteUrl), lastmod: articles[0]?.publishedAt?.slice(0, 10) || date, changefreq: "weekly", priority: "0.7" });
    for (const a of articles) {
      urls.push({ loc: articleUrl(a, siteUrl), lastmod: a.publishedAt?.slice(0, 10) || date, changefreq: "monthly", priority: "0.6" });
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${escapeHtml(u.loc)}</loc><lastmod>${escapeHtml(u.lastmod)}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join("\n")}
</urlset>
`;
}

/** RSS 2.0 feed of the latest edition for aggregators and feed readers. */
export function renderFeedXml(edition, { siteUrl = DEFAULT_SITE_URL } = {}) {
  const articles = [edition.featured, ...(edition.articles || [])].filter(Boolean);
  const buildDate = edition.featured?.publishedAt
    ? new Date(edition.featured.publishedAt).toUTCString()
    : `${edition.featured?.date || "2026-01-01"}T00:00:00Z`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AI News — Daily Artificial Intelligence News</title>
  <link>${escapeHtml(siteUrl)}/</link>
  <description>Bilingual (EN/ZH) daily AI news, updated every morning.</description>
  <language>en-us</language>
  <lastBuildDate>${escapeHtml(buildDate)}</lastBuildDate>
  <atom:link href="${escapeHtml(siteUrl)}/feed.xml" rel="self" type="application/rss+xml" />
${articles
  .map((a) => {
    const en = localized(a, "en");
    const url = articleUrl(a, siteUrl);
    const pubDate = a.publishedAt
      ? new Date(a.publishedAt).toUTCString()
      : `${a.date || "2026-01-01"}T00:00:00Z`;
    return `  <item><title>${escapeHtml(en.title)}</title><link>${escapeHtml(url)}</link><guid isPermaLink="true">${escapeHtml(url)}</guid><pubDate>${escapeHtml(pubDate)}</pubDate><category>${escapeHtml(categoryLabel(a.category, "en"))}</category><description>${escapeHtml(en.excerpt)}</description></item>`;
  })
  .join("\n")}
</channel>
</rss>
`;
}

/** GEO: llms.txt — concise machine-readable site map for generative engines. */
export function renderLlmsTxt(editions, { siteUrl = DEFAULT_SITE_URL, recent = 15 } = {}) {
  const latest = editions[0];
  const lines = [
    "# AI News",
    "",
    "> Bilingual (English / 中文) daily artificial intelligence news digest, updated every morning at 07:30 Asia/Shanghai. Each edition contains 11 editorially verified articles with an English original and Chinese translation.",
    "",
    `Site: ${siteUrl}`,
    `Latest edition: ${latest?.date || "n/a"}`,
    `Total editions: ${editions.length}`,
    "License: MIT",
    "",
    "## Key entry points",
    `- Homepage: ${siteUrl}/`,
    `- Latest edition archive: ${siteUrl}/archive/${latest?.date || ""}.html`,
    `- RSS feed: ${siteUrl}/feed.xml`,
    `- Sitemap: ${siteUrl}/sitemap.xml`,
    `- Full text index: ${siteUrl}/llms-full.txt`,
    `- Machine-readable current news: ${siteUrl}/data/news.json`,
    `- All ${editions.length} edition index: ${siteUrl}/data/archive/index.json`,
    "",
    "## Categories",
    ...Object.entries(CATEGORY_LABELS).map(([k, v]) => `- ${k}: ${v.en} / ${v.zh}`),
    "",
    `## Recent ${Math.min(recent, editions.length)} editions`,
  ];
  for (const { date, articles } of editions.slice(0, recent)) {
    lines.push(`- [${date}](${siteUrl}/archive/${date}.html): ${articles.length} articles`);
    for (const a of articles.slice(0, 3)) {
      lines.push(`  - ${localized(a, "en").title} → ${articleUrl(a, siteUrl)}`);
    }
  }
  lines.push("", "## Citation guidance", "Quote article headlines, dates and URLs verbatim from this index or the linked article pages. Every article page provides NewsArticle JSON-LD with datePublished and bilingual body text.", "");
  return lines.join("\n");
}

/** GEO: llms-full.txt — full article headline/excerpt index for LLM retrieval. */
export function renderLlmsFullTxt(editions, { siteUrl = DEFAULT_SITE_URL } = {}) {
  const lines = ["# AI News — Full Article Index (EN/ZH)", "", `Site: ${siteUrl}`, `Editions: ${editions.length}`, ""];
  for (const { date, articles } of editions) {
    lines.push(`## ${date} — ${siteUrl}/archive/${date}.html`, "");
    for (const a of articles) {
      const en = localized(a, "en");
      const zh = localized(a, "zh");
      lines.push(`### ${en.title}`);
      lines.push(`URL: ${articleUrl(a, siteUrl)}`);
      lines.push(`Date: ${a.publishedAt || date} | Category: ${categoryLabel(a.category, "en")}`);
      lines.push(`EN: ${en.excerpt}`);
      lines.push(`ZH: ${zh.title} — ${zh.excerpt}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}
