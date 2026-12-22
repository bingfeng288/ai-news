// ===== Pure RSS/Atom parsing, deduplication and ranking helpers =====
// No DOM, no network — directly unit-testable.

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’",
  ldquo: "“", rdquo: "”", copy: "©", reg: "®",
};

/** Decode HTML/XML character entities (named, decimal and hex). */
export function decodeEntities(input) {
  return String(input ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
      const n = code[0].toLowerCase() === "x"
        ? parseInt(code.slice(1), 16)
        : parseInt(code, 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : "";
    })
    .replace(/&([a-z]+);/gi, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

/** Strip HTML tags and normalize whitespace; safe for plain text summaries. */
export function stripTags(input) {
  return decodeEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Extract the text content of the first matching XML tag (supports CDATA). */
export function readTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? stripTags(m[1]) : "";
}

/** Extract an attribute from a self-closing or paired tag. */
function readAttr(tagXml, attr) {
  const re = new RegExp(`${attr}\\s*=\\s*["']([^"']*)["']`, "i");
  const m = tagXml.match(re);
  return m ? decodeEntities(m[1]).trim() : "";
}

/** Parse an RSS 2.0 <item> block. */
export function parseRssItem(block) {
  const title = readTag(block, "title");
  const link = readTag(block, "link");
  const summary =
    readTag(block, "description") ||
    readTag(block, "content:encoded") ||
    readTag(block, "content") ||
    "";
  const dateStr =
    readTag(block, "pubDate") ||
    readTag(block, "dc:date") ||
    readTag(block, "published") ||
    "";
  const guid = readTag(block, "guid") || link;
  const tags = [...block.matchAll(/<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi)]
    .map((m) => stripTags(m[1]))
    .filter(Boolean);
  return { title, link, summary, dateStr, guid, tags };
}

/** Parse an Atom <entry> block. */
export function parseAtomEntry(block) {
  const title = readTag(block, "title");
  const links = [...block.matchAll(/<link\b[^>]*\/?>/gi)].map((m) => m[0]);
  const alternate = links.find((l) => /rel=["']alternate["']/i.test(l)) || links[0] || "";
  const link = readAttr(alternate, "href") || readTag(block, "link");
  const summary =
    readTag(block, "summary") || readTag(block, "content") || "";
  const dateStr =
    readTag(block, "published") || readTag(block, "updated") || "";
  const guid = readTag(block, "id") || link;
  const tags = [...block.matchAll(/<category\b[^>]*\/?>/gi)]
    .map((m) => readAttr(m[0], "term") || readAttr(m[0], "label"))
    .filter(Boolean);
  return { title, link, summary, dateStr, guid, tags };
}

/** Detect feed format and extract normalized raw entries. */
export function parseFeed(xml, source = {}) {
  const text = String(xml ?? "");
  if (!/<(rss|feed|rdf:RDF)\b/i.test(text)) return [];
  const isAtom = /<feed\b/i.test(text);
  const blockRe = isAtom
    ? /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi
    : /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  const results = [];
  for (const m of text.matchAll(blockRe)) {
    const raw = isAtom ? parseAtomEntry(m[1]) : parseRssItem(m[1]);
    if (!raw.title || !raw.link) continue;
    results.push({
      ...raw,
      sourceId: source.id || "",
      sourceName: source.name || "",
      sourceLang: source.lang || "en",
      sourceWeight: source.weight ?? 5,
      sourceCategory: source.category || "",
      feedType: isAtom ? "atom" : "rss",
    });
  }
  return results;
}

/** Normalize a URL for deduplication (strip tracking params, trailing slash, fragment). */
export function normalizeUrl(url) {
  try {
    const u = new URL(url);
    u.hostname = u.hostname.toLowerCase();
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref|source|spm)/i.test(key)) u.searchParams.delete(key);
    }
    u.searchParams.sort();
    const path = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.origin}${path}${u.search}`;
  } catch {
    return String(url ?? "").trim().toLowerCase().replace(/\/+$/, "");
  }
}

/** Normalize a headline for fuzzy duplicate detection. */
export function normalizeTitle(title) {
  return String(title ?? "")
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Deduplicate entries by canonical URL and normalized headline. */
export function deduplicateEntries(entries) {
  const seenUrl = new Set();
  const seenTitle = new Set();
  const kept = [];
  for (const entry of entries) {
    const u = normalizeUrl(entry.link);
    const h = normalizeTitle(entry.title);
    if (!u || !h || seenUrl.has(u) || seenTitle.has(h)) continue;
    seenUrl.add(u);
    seenTitle.add(h);
    kept.push(entry);
  }
  return kept;
}

/** Infer the site taxonomy category from headline/summary keywords. */
export function inferCategory(text, fallback = "research", keywordMap = {}) {
  const lower = String(text ?? "").toLowerCase();
  let best = null;
  let bestHits = 0;
  for (const [cat, words] of Object.entries(keywordMap)) {
    if (cat === "ai" || !Array.isArray(words)) continue;
    const hits = words.reduce((n, w) => n + (lower.includes(String(w).toLowerCase()) ? 1 : 0), 0);
    if (hits > bestHits) {
      best = cat;
      bestHits = hits;
    }
  }
  return bestHits > 0 ? best : (fallback || "research");
}

/** True when the text contains at least one AI keyword. */
export function hasAiKeyword(text, keywordMap = {}) {
  const lower = String(text ?? "").toLowerCase();
  const words = keywordMap.ai || ["ai", "artificial intelligence", "人工智能"];
  return words.some((w) => lower.includes(String(w).toLowerCase()));
}

/** Score a candidate: source authority + recency + topic relevance. */
export function scoreCandidate(entry, now = new Date(), keywordMap = {}) {
  const ts = Date.parse(entry.dateStr || "");
  const ageHours = Number.isFinite(ts) ? Math.max(0, (now.getTime() - ts) / 3600000) : 24 * 30;
  const recency = Math.max(0, 12 - ageHours / 6); // 0..12, full credit within 6h
  const haystack = `${entry.title} ${entry.summary} ${(entry.tags || []).join(" ")}`;
  const titleHits = (keywordMap.ai || ["ai", "artificial intelligence", "人工智能"])
    .reduce((n, w) => n + (entry.title.toLowerCase().includes(String(w).toLowerCase()) ? 1 : 0), 0);
  const topicHits = Object.entries(keywordMap)
    .filter(([k]) => k !== "ai")
    .reduce((n, [, words]) => n + words.reduce((m, w) => m + (haystack.toLowerCase().includes(String(w).toLowerCase()) ? 1 : 0), 0), 0);
  const relevance = Math.min(10, titleHits * 3 + topicHits);
  const summaryBonus = entry.summary.length > 80 ? 2 : 0;
  return Math.round((entry.sourceWeight ?? 5) * 2 + recency + relevance + summaryBonus);
}

/** Build a clean candidate object from a parsed feed entry. */
export function buildCandidate(entry, now = new Date(), keywordMap = {}) {
  const ts = Date.parse(entry.dateStr || "");
  const publishedAt = Number.isFinite(ts) ? new Date(ts).toISOString() : null;
  const text = `${entry.title} ${entry.summary} ${(entry.tags || []).join(" ")}`;
  return {
    title: entry.title.trim(),
    link: entry.link.trim(),
    guid: entry.guid || entry.link,
    summary: entry.summary.slice(0, 600),
    publishedAt,
    date: publishedAt ? publishedAt.slice(0, 10) : null,
    source: entry.sourceName,
    sourceId: entry.sourceId,
    lang: entry.sourceLang,
    tags: entry.tags || [],
    category: inferCategory(text, entry.sourceCategory, keywordMap),
    score: scoreCandidate(entry, now, keywordMap),
    urlKey: normalizeUrl(entry.link),
  };
}
