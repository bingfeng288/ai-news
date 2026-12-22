// ===== Pure Utility Functions =====
// Extracted from app.js modules for unit testing — no DOM or state dependencies

/**
 * Find an article by id in the news data structure.
 * @param {number} id - Article id to search for
 * @param {object|null} newsData - The news data object with featured and articles
 * @returns {object|null} The found article or null
 */
export function findArticle(id, newsData) {
  if (!newsData) return null;
  if (newsData.featured && newsData.featured.id === id) return newsData.featured;
  if (!newsData.articles) return null;
  return newsData.articles.find((a) => a.id === id) || null;
}

/**
 * Filter articles by date string.
 * @param {Array} articles - Array of article objects
 * @param {string|null} date - Date string to filter by (e.g. "2026-07-26")
 * @returns {Array} Filtered articles matching the date, or all articles if date is falsy
 */
export function filterArticlesByDate(articles, date) {
  if (!Array.isArray(articles)) return [];
  if (!date) return [...articles];
  return articles.filter((a) => a.date === date);
}

/**
 * Validate an edition date string (YYYY-MM-DD format).
 * @param {string} dateStr - Date string to validate
 * @returns {boolean} Whether the date is a valid calendar date
 */
export function isValidEditionDate(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return false;
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) return false;
  const date = new Date(dateStr + "T00:00:00");
  if (isNaN(date.getTime())) return false;
  const [year, month, day] = dateStr.split("-").map(Number);
  return (
    date.getFullYear() === year &&
    date.getMonth() + 1 === month &&
    date.getDate() === day
  );
}

/**
 * Build the archive URL for a given edition date.
 * @param {string} date - Edition date string
 * @returns {string} The archive JSON file path
 */
export function buildEditionUrl(date) {
  return "data/archive/" + date + ".json";
}

/** Escape text for safe interpolation into HTML. */
export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Localised sub-object of an article, falling back to English, then empty. */
export function localized(article, lang) {
  if (!article) return { title: "", excerpt: "", content: "" };
  return article[lang] || article.en || { title: "", excerpt: "", content: "" };
}

/** Filter articles by category, or return all when no category is given. */
export function filterArticlesByCategory(articles, category) {
  if (!Array.isArray(articles)) return [];
  if (!category) return [...articles];
  return articles.filter((a) => a.category === category);
}

/**
 * Convert plain-text article content (paragraphs, "- " / "1. " lists,
 * **bold**) into safe HTML, grouping consecutive list items in one <ul>.
 */
export function buildContentHtml(content) {
  if (!content) return "";
  const inline = (text) =>
    escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  let html = "";
  let inList = false;
  const closeList = () => {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  };
  for (const raw of String(content).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^(?:[-*]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${inline(bullet[1])}</li>`;
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

/**
 * Estimate reading time in minutes from the actual article body.
 * Uses 350 CJK characters/min and 220 Latin words/min, rounded up, minimum 1.
 * @param {string} content - Article body (markdown allowed)
 * @returns {number} Estimated minutes
 */
export function estimateReadTime(content) {
  if (!content || typeof content !== "string") return 1;
  const plain = content
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^\s*(?:[-*]|\d+[.)])\s+/gm, "");
  const cjk = (plain.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g) || []).length;
  const words = (
    plain.replace(/[\u3400-\u9FFF\uF900-\uFAFF]/g, " ").match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) || []
  ).length;
  return Math.max(1, Math.ceil(cjk / 350 + words / 220));
}

/**
 * Compute a real relative publication label from an ISO 8601 timestamp.
 * Returns { key, count } for i18n lookup, { key: "time.absoluteDate", absolute } after 30 days,
 * or null when the timestamp is missing/invalid.
 * @param {string} publishedAt - ISO 8601 timestamp with timezone
 * @param {Date} now - Reference time (defaults to current time)
 */
export function formatRelativeTime(publishedAt, now = new Date()) {
  const ts = typeof publishedAt === "number" ? publishedAt : Date.parse(publishedAt);
  if (!Number.isFinite(ts) || !(now instanceof Date) || isNaN(now.getTime())) return null;
  const diffMs = now.getTime() - ts;
  if (diffMs < 60_000) return { key: "time.justNow" };
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return { key: "time.minutesAgo", count: minutes };
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 24) return { key: "time.hoursAgo", count: hours };
  const days = Math.floor(diffMs / 86_400_000);
  if (days < 30) return { key: "time.daysAgo", count: days };
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return { key: "time.absoluteDate", absolute: `${yyyy}-${mm}-${dd}` };
}

/** Inline SVG placeholder used when a news image fails to load. */
export const FALLBACK_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='450'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%236366f1'/%3E%3Cstop offset='1' stop-color='%238b5cf6'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='100%25' height='100%25' fill='url(%23g)'/%3E%3Ctext x='50%25' y='54%25' font-family='sans-serif' font-size='42' fill='white' text-anchor='middle'%3E🤖 AI News%3C/text%3E%3C/svg%3E";
