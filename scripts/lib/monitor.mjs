// ===== Pure monitoring evaluation helpers =====

/** Safely parse all JSON-LD blocks in an HTML document. */
export function extractJsonLd(html) {
  const blocks = [...String(html ?? "").matchAll(/<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const parsed = [];
  for (const m of blocks) {
    try {
      parsed.push(JSON.parse(m[1]));
    } catch (_e) {
      // invalid JSON-LD is reported as a failed check by the caller
    }
  }
  return parsed;
}

/** Flatten @graph structures into a list of @type names. */
export function jsonLdTypes(graphs) {
  const types = [];
  for (const g of graphs) {
    const nodes = Array.isArray(g?.["@graph"]) ? g["@graph"] : [g];
    for (const node of nodes) {
      if (node?.["@type"]) types.push(...(Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]]));
    }
  }
  return types;
}

/** Check SEO/GEO integrity of the rendered homepage HTML. */
export function evaluateHomepage(html, { expectedTitle, expectedDate = "", siteUrl = "" } = {}) {
  const text = String(html ?? "");
  const ld = extractJsonLd(text);
  const types = jsonLdTypes(ld);
  const items = [
    { name: "HTML5 doctype", pass: /^\s*<!DOCTYPE html>/i.test(text), detail: "document type" },
    { name: "title", pass: /<title>[^<]{5,}<\/title>/i.test(text), detail: "page title" },
    { name: "meta description", pass: /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{20,}/i.test(text), detail: "meta description" },
    { name: "canonical", pass: /<link[^>]+rel=["']canonical["'][^>]+href=["']https?:\/\//i.test(text), detail: "canonical URL" },
    { name: "hreflang en/zh", pass: /hreflang=["']en["']/i.test(text) && /hreflang=["']zh["']/i.test(text), detail: "bilingual alternates" },
    { name: "Open Graph", pass: /og:title/i.test(text) && /og:description/i.test(text), detail: "OG tags" },
    { name: "Baidu site verification", pass: /<meta[^>]+name=["']baidu-site-verification["'][^>]+content=["'][A-Za-z0-9_-]{8,64}["']/i.test(text), detail: "Baidu HTML tag" },
    { name: "Social widget assets", pass: /src="js\/public-config\.js(?:\?v=[a-f0-9]{8})?"/.test(text) && /src="js\/modules\/social-widget\.js(?:\?v=[a-f0-9]{8})?"/.test(text), detail: "comments / likes / shares" },
    { name: "JSON-LD valid", pass: ld.length > 0 && types.includes("WebSite") && types.includes("ItemList"), detail: `types=${types.join(",")}` },
    { name: "prerendered articles", pass: /href=["'][^"']*\/articles\/\d{4}-\d{2}-\d{2}\/\d+\.html/i.test(text), detail: "crawlable article links" },
  ];
  if (expectedTitle) {
    items.push({ name: "latest headline present", pass: text.includes(expectedTitle.slice(0, 60)), detail: expectedTitle.slice(0, 60) });
  }
  if (expectedDate) {
    items.push({ name: "current edition title", pass: text.includes(expectedDate), detail: expectedDate });
    if (siteUrl) {
      items.push({ name: "canonical points to site", pass: text.includes(`rel="canonical" href="${siteUrl}/"`), detail: siteUrl });
    }
  }
  return { pass: items.every((i) => i.pass), checks: items };
}

/** Check that an article page carries NewsArticle structured data and bilingual body. */
export function evaluateArticlePage(html) {
  const text = String(html ?? "");
  const types = jsonLdTypes(extractJsonLd(text));
  const items = [
    { name: "NewsArticle JSON-LD", pass: types.includes("NewsArticle"), detail: types.join(",") },
    { name: "BreadcrumbList JSON-LD", pass: types.includes("BreadcrumbList"), detail: "breadcrumbs" },
    { name: "bilingual body", pass: /lang="en"/i.test(text) && /lang="zh"/i.test(text), detail: "en + zh" },
    { name: "time element", pass: /<time\s+datetime=/i.test(text), detail: "datePublished" },
  ];
  return { pass: items.every((i) => i.pass), checks: items };
}

/** Check publication freshness of the current edition. */
export function evaluateFreshness(newsData, { now = new Date(), maxAgeHours = 26 } = {}) {
  const pub = newsData?.featured?.publishedAt;
  const ts = Date.parse(pub || "");
  if (!Number.isFinite(ts)) {
    return { pass: false, ageHours: null, detail: "missing or invalid publishedAt" };
  }
  const ageHours = Math.max(0, (now.getTime() - ts) / 3600000);
  return {
    pass: ageHours <= maxAgeHours,
    ageHours: Math.round(ageHours * 10) / 10,
    detail: `${pub} (${Math.round(ageHours * 10) / 10}h ago, limit ${maxAgeHours}h)`,
  };
}

/** Only transient failures (network error / timeout / 5xx) deserve one retry. */
export function shouldRetry(result) {
  return Boolean(result?.error) || Number(result?.status) >= 500;
}

/** Summarize a list of check results. */
export function summarize(results) {
  const failed = results.filter((r) => !r.pass);
  return {
    pass: failed.length === 0,
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    failedNames: failed.map((r) => r.name),
  };
}
