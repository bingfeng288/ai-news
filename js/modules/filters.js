// ===== Search, category chips & edition date filtering =====
import * as state from "./state.js";
import { t } from "./i18n-integration.js";
import { icon, CATEGORY_ICONS } from "./icons.js";
import { escapeHtml } from "../utils.js";
import { filterArticles } from "./search-utils.js";

let bound = false;
let cachedEditions = [];

export function getEditions() {
  return cachedEditions;
}

function availableCategories() {
  const all = state.newsData ? [state.newsData.featured, ...(state.newsData.articles || [])] : [];
  const counts = {};
  for (const a of all) if (a) counts[a.category] = (counts[a.category] || 0) + 1;
  return Object.keys(counts).map((key) => ({ key, count: counts[key] }));
}

export function visibleArticles() {
  const articles = state.newsData?.articles || [];
  const todays = filterArticles(articles, { date: state.newsData?.featured?.date });
  const opts = {
    query: state.searchQuery,
    category: state.activeCategory,
    lang: state.currentLang,
  };
  if (!state.searchQuery && !state.activeCategory) return filterArticles(todays, opts);
  // The hero article lives outside the grid, but must still be discoverable
  // when a user filters by its category or searches for its headline.
  const featured = state.newsData?.featured;
  const pool = featured ? [featured, ...todays] : todays;
  return filterArticles(pool, opts);
}

export function renderFilterToolbar({ editions = cachedEditions } = {}) {
  cachedEditions = editions;
  const root = document.getElementById("filter-toolbar");
  if (!root) return;
  const cats = availableCategories();
  const chips = [
    `<button type="button" class="filter-chip${!state.activeCategory ? " active" : ""}" data-category="" aria-pressed="${!state.activeCategory}">${escapeHtml(t("ui.allCategories"))}</button>`,
    ...cats.map(({ key, count }) => `
      <button type="button" class="filter-chip${state.activeCategory === key ? " active" : ""}" data-category="${escapeHtml(key)}" aria-pressed="${state.activeCategory === key}">
        ${icon(CATEGORY_ICONS[key] || "tag", { size: 15 })}
        <span>${escapeHtml(t("categories." + key))}</span>
        <span class="chip-count">${count}</span>
      </button>`),
  ].join("");

  const dateOptions = editions
    .filter((e) => e?.date)
    .slice(0, 60)
    .map((e) => `<option value="${escapeHtml(e.date)}"${state.viewingEdition === e.date ? " selected" : ""}>${escapeHtml(e.date)}</option>`)
    .join("");

  const hasFilter = Boolean(state.searchQuery || state.activeCategory);
  const count = visibleArticles().length;
  root.innerHTML = `
    <div class="toolbar-row">
      <div class="search-field">
        ${icon("search", { size: 18 })}
        <input type="search" id="site-search" class="search-input" value="${escapeHtml(state.searchQuery)}" placeholder="${escapeHtml(t("ui.searchPlaceholder"))}" aria-label="${escapeHtml(t("ui.searchLabel"))}" autocomplete="off" />
        <kbd class="search-kbd" aria-hidden="true">/</kbd>
      </div>
      <div class="toolbar-controls">
        <label class="edition-select-wrap">
          ${icon("calendar", { size: 16 })}
          <select id="edition-select" class="edition-select" aria-label="${escapeHtml(t("ui.selectEdition"))}">
            <option value="">${escapeHtml(t("ui.latestEdition"))}</option>
            ${dateOptions}
          </select>
        </label>
        <button type="button" class="btn btn-ghost btn-sm clear-filters${hasFilter ? "" : " hidden"}" id="clear-filters">${icon("close", { size: 15 })} ${escapeHtml(t("ui.clearFilters"))}</button>
      </div>
    </div>
    <div class="chip-row" id="category-chips" role="group" aria-label="${escapeHtml(t("ui.filterByCategory"))}">${chips}</div>
    <div class="toolbar-status" id="toolbar-status">${escapeHtml(t("ui.showingArticles").replace("{n}", String(count)))}</div>`;
}

/** Lightweight state sync — never rebuilds the search input (would lose focus). */
export function syncToolbarState() {
  document.querySelectorAll(".filter-chip").forEach((chip) => {
    const key = chip.getAttribute("data-category") || null;
    const active = state.activeCategory === key;
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  const select = document.getElementById("edition-select");
  if (select) select.value = state.viewingEdition || "";
  updateToolbarStatus();
}

export function updateToolbarStatus() {
  const el = document.getElementById("toolbar-status");
  if (el) el.textContent = t("ui.showingArticles").replace("{n}", String(visibleArticles().length));
  const clear = document.getElementById("clear-filters");
  if (clear) clear.classList.toggle("hidden", !(state.searchQuery || state.activeCategory));
}

export function initFilterToolbar({ onFeedChange, onDateChange, editions = [] } = {}) {
  cachedEditions = editions;
  const root = document.getElementById("filter-toolbar");
  if (!root || bound) return;
  bound = true;

  let debounce;
  root.addEventListener("input", (e) => {
    if (e.target.id !== "site-search") return;
    clearTimeout(debounce);
    const value = e.target.value;
    debounce = setTimeout(() => {
      state.setSearchQuery(value);
      onFeedChange?.();
      updateToolbarStatus();
    }, 120);
  });

  root.addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (chip) {
      const key = chip.getAttribute("data-category") || null;
      state.setActiveCategory(state.activeCategory === key ? null : key);
      renderFilterToolbar({ editions: cachedEditions });
      onFeedChange?.();
      return;
    }
    if (e.target.closest("#clear-filters")) {
      state.setSearchQuery("");
      state.setActiveCategory(null);
      const input = document.getElementById("site-search");
      if (input) input.value = "";
      renderFilterToolbar({ editions: cachedEditions });
      onFeedChange?.();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.id !== "edition-select") return;
    onDateChange?.(e.target.value);
  });

  document.addEventListener("keydown", (e) => {
    const input = document.getElementById("site-search");
    if (!input || input.offsetParent === null) return;
    const tag = document.activeElement?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      input.focus();
    } else if (e.key === "Escape" && document.activeElement === input) {
      input.value = "";
      state.setSearchQuery("");
      onFeedChange?.();
      updateToolbarStatus();
      input.blur();
    }
  });
}
