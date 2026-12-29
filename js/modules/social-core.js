// ===== Social features: pure logic shared by SPA and static article pages =====
// No DOM / Supabase dependencies so every decision is unit-testable.

export const MAX_COMMENT_LENGTH = 1000;
export const ARTICLE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}\/\d+$/;
export const SHARE_CHANNELS = ["copy", "native", "x", "weibo", "linkedin", "email"];

/** Stable cross-surface article identity: '<date>/<id>'. */
export function makeArticleKey(date, id) {
  const d = String(date ?? "").trim();
  const n = Number(id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isInteger(n) || n < 0) return "";
  return `${d}/${n}`;
}

export function isValidArticleKey(key) {
  return ARTICLE_KEY_PATTERN.test(String(key ?? ""));
}

export function parseArticleKey(key) {
  if (!isValidArticleKey(key)) return null;
  const [date, id] = String(key).split("/");
  return { date, id: Number(id) };
}

/** Resolve article key from a static page pathname like /articles/2026-12-29/0.html */
export function articleKeyFromPath(pathname = "") {
  const m = String(pathname).match(/\/articles\/(\d{4}-\d{2}-\d{2})\/(\d+)\.html\/?$/);
  return m ? makeArticleKey(m[1], m[2]) : "";
}

/** Privacy-first display name: never expose a full email address. */
export function maskAuthor(identifier = "") {
  const raw = String(identifier ?? "").trim();
  if (!raw) return "***";
  const local = raw.includes("@") ? raw.split("@")[0] : raw;
  const clean = local.replace(/[\s<>"']/g, "");
  if (!clean) return "***";
  const chars = Array.from(clean);
  if (chars.length === 1) return "*";
  if (chars.length === 2) return `${chars[0]}*`;
  return `${chars.slice(0, 2).join("")}***`;
}

export function validateCommentBody(body) {
  const value = String(body ?? "").trim();
  if (!value) return { ok: false, value, reason: "empty" };
  if (value.length > MAX_COMMENT_LENGTH) {
    return { ok: false, value, reason: "too_long" };
  }
  return { ok: true, value, reason: "" };
}

export function isAllowedChannel(channel) {
  return SHARE_CHANNELS.includes(String(channel ?? ""));
}

/** Build canonical share URLs for external channels. */
export function shareUrl(channel, url, title = "") {
  if (!isAllowedChannel(channel)) return "";
  const target = String(url || "");
  const text = String(title || "");
  const enc = (s) => encodeURIComponent(s);
  switch (channel) {
    case "x":
      return `https://twitter.com/intent/tweet?url=${enc(target)}&text=${enc(text)}`;
    case "weibo":
      return `https://service.weibo.com/share/share.php?url=${enc(target)}&title=${enc(text)}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${enc(target)}`;
    case "email":
      return `mailto:?subject=${enc(text)}&body=${enc(target)}`;
    default:
      return target;
  }
}

/** Optimistic like state transition. */
export function applyLikeToggle(state, liked = !state.liked) {
  const count = Math.max(0, Number(state.count || 0) + (liked ? 1 : -1));
  return { liked: Boolean(liked), count };
}

/** Newest comments first; stable on equal timestamps by id. */
export function sortComments(comments = []) {
  return [...comments].sort((a, b) => {
    const ta = Date.parse(a.created_at || "") || 0;
    const tb = Date.parse(b.created_at || "") || 0;
    if (tb !== ta) return tb - ta;
    return String(b.id || "").localeCompare(String(a.id || ""));
  });
}

/** Relative time descriptor; caller maps `key` through i18n. */
export function formatCommentTime(iso, now = Date.now()) {
  const ts = Date.parse(String(iso || ""));
  if (!Number.isFinite(ts)) return { key: "", count: 0, absolute: "" };
  const absolute = new Date(ts).toISOString().slice(0, 10);
  const diff = Math.max(0, Math.floor((now - ts) / 1000));
  if (diff < 60) return { key: "social.justNow", count: 0, absolute };
  if (diff < 3600) return { key: "social.minutesAgo", count: Math.floor(diff / 60), absolute };
  if (diff < 86400) return { key: "social.hoursAgo", count: Math.floor(diff / 3600), absolute };
  if (diff < 2592000) return { key: "social.daysAgo", count: Math.floor(diff / 86400), absolute };
  return { key: "", count: 0, absolute };
}

/** Detect uninitialized schema (PGRST205 / 404) so the UI degrades gracefully. */
export function isSchemaMissingError(error) {
  if (!error) return false;
  const code = String(error.code || "");
  const status = Number(error.status || 0);
  const message = String(error.message || "");
  return code === "PGRST205" || status === 404 || /could not find the table|schema cache/i.test(message);
}
