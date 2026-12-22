// ===== Bookmarks (localStorage) =====
import { icon } from "./icons.js";

const BOOKMARKS_KEY = "ai-news-bookmarks";
const BOOKMARKS_MAX = 100;
const EVENT_NAME = "ai-news:bookmarks";

export function getBookmarks() {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_e) {
    return [];
  }
}

export function isBookmarked(id) {
  return getBookmarks().some((b) => b.id === Number(id));
}

export function toggleBookmark(article) {
  if (!article) return getBookmarks();
  const id = Number(article.id);
  const lang = localStorage.getItem("lang") || "en";
  const list = getBookmarks();
  const existed = list.some((b) => b.id === id);
  const next = existed
    ? list.filter((b) => b.id !== id)
    : [
        {
          id,
          category: article.category,
          image: article.image,
          date: article.date,
          title: article[lang]?.title || article.en?.title || "",
          excerpt: article[lang]?.excerpt || article.en?.excerpt || "",
          ts: Date.now(),
        },
        ...list,
      ].slice(0, BOOKMARKS_MAX);
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  } catch (_e) {
    // quota exceeded: keep in-memory state only
  }
  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
  } catch (_e) {
    // CustomEvent unavailable
  }
  return next;
}

export function clearBookmarks() {
  try {
    localStorage.removeItem(BOOKMARKS_KEY);
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: [] }));
  } catch (_e) {
    // ignore
  }
}

/** Bookmark toggle button reused by cards, hero and article detail. */
export function bookmarkButton(article, { label = "Bookmark", size = 18 } = {}) {
  const active = isBookmarked(article.id);
  return `<button type="button" class="bookmark-btn${active ? " active" : ""}" data-bookmark-id="${Number(article.id)}" aria-pressed="${active}" aria-label="${label}" title="${label}" onclick="window.toggleBookmark(${Number(article.id)}, event)">${icon(active ? "bookmark-filled" : "bookmark", { size })}</button>`;
}

export function onBookmarksChanged(handler) {
  window.addEventListener(EVENT_NAME, () => handler());
}

window.toggleBookmark = function (id, event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  const article = window.__findArticleById?.(id);
  if (!article) return;
  toggleBookmark(article);
  document.querySelectorAll(`[data-bookmark-id="${Number(id)}"]`).forEach((btn) => {
    const active = isBookmarked(id);
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
    btn.innerHTML = icon(active ? "bookmark-filled" : "bookmark", { size: 18 });
  });
  window.__onBookmarksChanged?.();
};

window.clearBookmarks = clearBookmarks;
