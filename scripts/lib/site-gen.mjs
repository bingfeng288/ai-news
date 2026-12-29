// ===== Static pre-rendering, SEO & GEO generators =====
// Pure functions: produce deterministic HTML/XML/TXT from news editions.

import { escapeHtml, buildContentHtml, estimateReadTime, localized } from "../../js/utils.js";
import { versionAssetUrl } from "./asset-version.mjs";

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
  baiduVerification = "",
}) {
  const img = image || `${siteUrl}/og-default.svg`;
  const enUrl = canonical.includes("?") ? `${canonical}&lang=en` : `${canonical}?lang=en`;
  const zhUrl = canonical.includes("?") ? `${canonical}&lang=zh` : `${canonical}?lang=zh`;
  return `  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="theme-color" content="#0b1b2f" />
  ${baiduVerification ? `<meta name="baidu-site-verification" content="${escapeHtml(baiduVerification)}" />` : ""}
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

const SOCIAL_STATIC_CSS = `
    .hidden { display:none !important; }
    .social-auth-hint { margin-bottom:12px; font-size:12px; color:var(--muted); }
    .social-auth-hint a { font-weight:700; }
    .social-bar { display:flex; align-items:center; flex-wrap:wrap; gap:10px; margin:32px 0 20px; padding:12px 16px; background:var(--card); border:1px solid var(--line); border-radius:10px; }
    .social-action { display:inline-flex; align-items:center; gap:8px; min-height:36px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--surface); color:var(--body); font:inherit; font-size:13px; font-weight:600; cursor:pointer; }
    .social-action:hover, .social-action.active { border-color:var(--gold); color:var(--gold-hover); background:rgba(184,137,46,.1); }
    .social-count { font-family:var(--mono); font-size:12px; color:var(--muted); }
    .social-share-wrap { position:relative; }
    .social-share-menu { position:absolute; right:0; top:calc(100% + 8px); z-index:30; min-width:196px; padding:8px; background:var(--card); border:1px solid var(--line); border-radius:10px; box-shadow:0 12px 32px rgba(0,0,0,.18); display:flex; flex-direction:column; gap:2px; }
    .social-share-title { font-size:11px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); padding:6px 10px; }
    .social-share-menu button, .social-share-menu a { display:flex; align-items:center; gap:10px; width:100%; padding:8px 10px; border:0; border-radius:6px; background:transparent; color:var(--body); font:inherit; font-size:13px; text-align:left; text-decoration:none; cursor:pointer; }
    .social-share-menu button:hover, .social-share-menu a:hover { background:var(--surface); color:var(--gold-hover); }
    .social-feedback { margin-left:auto; font-size:12px; color:var(--gold-hover); }
    .social-comments { margin:28px 0; padding:24px; background:var(--card); border:1px solid var(--line); border-radius:12px; }
    .social-comments-title { display:flex; align-items:center; gap:8px; font-family:var(--display); font-size:20px; color:var(--navy); margin:0 0 16px; }
    [data-theme="dark"] .social-comments-title { color:var(--text); }
    .social-comments-title svg { color:var(--gold); }
    .social-comments-count { font-family:var(--mono); font-size:12px; color:var(--muted); background:var(--surface); border-radius:999px; padding:2px 9px; }
    .social-notice { margin-bottom:12px; padding:8px 12px; border-left:3px solid var(--gold); background:rgba(184,137,46,.12); color:var(--body); font-size:12px; border-radius:6px; }
    .social-form { margin-bottom:24px; }
    .social-input { width:100%; min-height:92px; padding:12px; border:1px solid var(--line); border-radius:8px; background:var(--card); color:var(--body); font:inherit; font-size:14px; line-height:1.6; resize:vertical; }
    .social-input:focus { outline:0; border-color:var(--gold); }
    .social-form-foot { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:8px; }
    .social-submit { display:inline-flex; align-items:center; gap:6px; min-height:34px; padding:0 16px; border:1px solid var(--gold); border-radius:6px; background:var(--navy); color:#fff; font:inherit; font-size:13px; font-weight:700; cursor:pointer; }
    .social-submit:disabled { opacity:.5; cursor:not-allowed; }
    .social-comment-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:16px; }
    .social-comment { display:flex; gap:12px; align-items:flex-start; }
    .social-avatar { flex:none; width:34px; height:34px; border-radius:50%; background:var(--navy); color:var(--gold); display:grid; place-items:center; font-family:var(--mono); font-weight:700; font-size:13px; }
    .social-comment-body { flex:1; min-width:0; }
    .social-comment-head { display:flex; align-items:center; gap:8px; }
    .social-author { font-weight:700; font-size:13px; color:var(--body); }
    .social-time { font-family:var(--mono); font-size:11px; color:var(--muted); }
    .social-delete { margin-left:auto; display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; border:0; border-radius:6px; background:transparent; color:var(--muted); cursor:pointer; }
    .social-delete:hover { color:#b8423e; background:var(--surface); }
    .social-comment-text { margin:4px 0 0; color:var(--body); font-size:14px; line-height:1.65; white-space:pre-wrap; word-break:break-word; }
    .social-empty { padding:16px; text-align:center; font-size:13px; color:var(--muted); background:var(--surface); border-radius:6px; }
    @media (max-width:600px) { .social-comments{padding:16px;} .social-share-menu{left:0;right:auto;} .social-feedback{width:100%;margin-left:0;} }`;

function staticPageShell({ head, body, bodyClass = "", analyticsHtml = "", extraCss = "", scriptsHtml = "" }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
${head}
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='18' fill='%230b1b2f'/%3E%3Cpath d='M50 20 78 50 50 80 22 50Z' fill='%23c9a24b'/%3E%3C/svg%3E" />${analyticsHtml ? `\n${analyticsHtml}` : ""}
  <script>(function(){var t=localStorage.getItem('theme');if(t)document.documentElement.setAttribute('data-theme',t);})()</script>
  <style>
    :root { color-scheme:light; --navy:#0b1b2f; --card:#ffffff; --gold:#b8892e; --gold-hover:#9c7222; --text:#f7f1e4; --muted:#a9bcd2; --bg:#f7f9fc; --surface:#eef2f8; --body:#354a66; --line:#dce4ef; --display:Georgia,"Source Han Serif CN","Songti SC",serif; --sans:-apple-system,BlinkMacSystemFont,"Inter","Noto Sans SC","PingFang SC",sans-serif; --mono:ui-monospace,"SF Mono",Menlo,monospace; }
    [data-theme="dark"] { color-scheme:dark; --navy:#071426; --card:#10243d; --gold:#dfb45f; --gold-hover:#efc879; --text:#f0f5fb; --muted:#8ea5c0; --bg:#071426; --surface:#0c1e36; --body:#c3d4e8; --line:#213a59; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:var(--sans); background:var(--bg); color:var(--body); line-height:1.75; transition:background .3s,color .3s; }
    a { color:var(--gold); }
    header { background:linear-gradient(135deg,#102a4c,var(--navy)); color:var(--text); padding:20px 24px; border-bottom:3px solid var(--gold); }
    header .wrap, main.wrap, footer .wrap { max-width:880px; margin:0 auto; }
    header a { color:var(--text); text-decoration:none; font-weight:700; }
    .brand { display:flex; align-items:center; gap:10px; font-size:20px; font-family:var(--display); letter-spacing:-.01em; }
    .brand::before { content:"◆"; color:var(--gold); }
    main.wrap { padding:32px 24px 64px; }
    .crumb { font-size:12px; font-family:var(--mono); color:var(--muted); margin-bottom:18px; }
    .tag { display:inline-block; background:rgba(184,137,46,.12); color:var(--gold-hover); border-left:3px solid var(--gold); padding:4px 10px; font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; margin-bottom:12px; }
    h1 { font-family:var(--display); font-size:34px; line-height:1.25; letter-spacing:-.02em; color:var(--navy); margin:0 0 12px; }
    [data-theme="dark"] h1, [data-theme="dark"] h2 { color:var(--text); }
    h2 { font-family:var(--display); font-size:21px; color:var(--navy); border-left:4px solid var(--gold); padding-left:12px; margin:36px 0 12px; }
    .meta { display:flex; flex-wrap:wrap; gap:16px; color:var(--muted); font-size:12px; font-family:var(--mono); margin-bottom:20px; }
    figure { margin:0 0 24px; }
    figure img { width:100%; max-height:420px; object-fit:cover; border-radius:10px; }
    figcaption { font-size:12px; color:var(--muted); margin-top:6px; }
    .lead { font-size:17px; color:var(--body); background:var(--card); border-left:4px solid var(--gold); padding:14px 18px; border-radius:6px; }
    .body p { margin:0 0 14px; }
    .body ul { padding-left:22px; }
    .edition-list, .related { list-style:none; padding:0; }
    .edition-list li, .related li { background:var(--card); border:1px solid var(--line); border-left:3px solid var(--gold); border-radius:8px; padding:14px 18px; margin-bottom:10px; }
    .edition-list a, .related a { font-weight:600; text-decoration:none; font-family:var(--display); }
    footer { background:var(--navy); color:var(--muted); padding:24px; font-size:12px; }
    .static-theme-toggle { position:fixed; right:20px; bottom:20px; z-index:99; width:42px; height:42px; border-radius:50%; border:1px solid var(--gold); background:var(--navy); color:var(--gold); font-size:17px; cursor:pointer; box-shadow:0 6px 18px rgba(0,0,0,.2); }
    @media (max-width:600px) { h1{font-size:25px;} main.wrap{padding:20px 16px 44px;} }
    [hidden] { display:none !important; }${extraCss}
  </style>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
<button type="button" class="static-theme-toggle" aria-label="Toggle theme" title="Toggle theme" onclick="(function(){var r=document.documentElement;var n=r.getAttribute('data-theme')==='dark'?'light':'dark';r.setAttribute('data-theme',n);localStorage.setItem('theme',n);})()">◐</button>
${body}
${scriptsHtml}
</body>
</html>
`;
}

/** Full standalone article page (bilingual, indexable, with NewsArticle + BreadcrumbList JSON-LD). */
export function renderArticlePage(article, { siteUrl = DEFAULT_SITE_URL, related = [], analyticsHtml = "", baiduVerification = "", assetVersion = "" } = {}) {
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
      baiduVerification,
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
    <div id="social-widget" data-social-article-key="${escapeHtml(article.date)}/${escapeHtml(article.id)}"></div>
  </article>
  ${relatedHtml}
  <p class="crumb"><a href="${escapeHtml(archiveUrl(article.date, siteUrl))}">← ${escapeHtml(article.date)} 全部文章 / All articles</a> · <a href="${escapeHtml(siteUrl)}/">返回首页 / Back to Home</a></p>
</main>
<footer><div class="wrap">© 2026 AI News · <a href="${escapeHtml(siteUrl)}/llms.txt" style="color:var(--gold)">llms.txt</a> · <a href="${escapeHtml(siteUrl)}/sitemap.xml" style="color:var(--gold)">sitemap.xml</a></div></footer>
<script>(function(){var l=new URLSearchParams(location.search).get('lang');if(l==='en'||l==='zh'){document.querySelectorAll('.lang-'+l).forEach(function(n){n.hidden=true;});}})();</script>`;

  return staticPageShell({
    head,
    body,
    analyticsHtml,
    extraCss: SOCIAL_STATIC_CSS,
    scriptsHtml: [
      `<script src="${escapeHtml(versionAssetUrl(`${siteUrl}/js/public-config.js`, assetVersion))}"></script>`,
      `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js" crossorigin="anonymous"></script>`,
      `<script src="${escapeHtml(versionAssetUrl(`${siteUrl}/js/i18n.js`, assetVersion))}"></script>`,
      `<script type="module" src="${escapeHtml(versionAssetUrl(`${siteUrl}/js/modules/social-widget.js`, assetVersion))}"></script>`,
    ].join("\n"),
  });
}

/** Edition archive page listing every article with indexable links. */
export function renderArchivePage(date, articles, { siteUrl = DEFAULT_SITE_URL, analyticsHtml = "", baiduVerification = "" } = {}) {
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
      baiduVerification,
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
