// ===== Pure helpers for search, filtering and reading experience =====
// No DOM dependencies so every boundary case is directly unit-testable.

export function normalizeQuery(query) {
  return String(query ?? "").trim().toLowerCase();
}

/** Match title, excerpt and category across both languages. */
export function matchesSearch(article, query, lang = "en") {
  const q = normalizeQuery(query);
  if (!q || !article) return true;
  const data = article[lang] || article.en || {};
  const fields = [
    data.title,
    data.excerpt,
    article.category,
    article.en?.title,
    article.zh?.title,
  ];
  return fields.some((f) => String(f ?? "").toLowerCase().includes(q));
}

export function filterArticles(articles, { query = "", category = null, date = null, lang = "en" } = {}) {
  const list = Array.isArray(articles) ? articles : [];
  return list.filter((a) =>
    matchesSearch(a, query, lang) &&
    (!category || a.category === category) &&
    (!date || a.date === date)
  );
}

export function clampFontScale(value, min = 0.85, max = 1.3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

/** Compute 0..100 reading progress with safe division by zero. */
export function readingProgress(scrollTop, scrollHeight, clientHeight) {
  const scrollable = Number(scrollHeight) - Number(clientHeight);
  if (!Number.isFinite(scrollable) || scrollable <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((Number(scrollTop) / scrollable) * 100)));
}

/**
 * Annotate the first `limit` emphasized paragraphs with anchors and build a TOC.
 * Article bodies use "**Heading:** body" as their section convention.
 */
export function buildArticleToc(html, limit = 4) {
  const source = String(html ?? "");
  let index = 0;
  const items = [];
  const annotated = source.replace(/<p>([\s\S]*?)<\/p>/g, (match, inner) => {
    if (items.length >= limit) return match;
    const strong = inner.match(/^<strong>([\s\S]*?)<\/strong>/);
    if (!strong) return match;
    const label = strong[1].replace(/[：:]\s*$/, "").trim();
    if (!label) return match;
    index += 1;
    const id = `article-section-${index}`;
    items.push({ id, label });
    return `<p id="${id}">${inner}</p>`;
  });
  return { html: annotated, items };
}
