// ===== Content Rendering =====
import * as state from "./state.js";
import { t } from "./i18n-integration.js";
import { recordRead } from "./history.js";
import { icon, CATEGORY_ICONS } from "./icons.js";
import { bookmarkButton } from "./bookmarks.js";
import { visibleArticles } from "./filters.js";
import { renderReaderTools, renderArticleToc } from "./reader.js";
import { makeArticleKey } from "./social-core.js";
import { renderSocialBar, renderCommentsPanel } from "./social-widget.js";
import {
  findArticle as findArticlePure,
  escapeHtml,
  localized,
  buildContentHtml,
  estimateReadTime,
  formatRelativeTime,
  FALLBACK_IMAGE,
} from "../utils.js";

const imgTag = (src, alt, cls, loading = "lazy") =>
  `<img src="${escapeHtml(src || FALLBACK_IMAGE)}" alt="${escapeHtml(alt || "")}" class="${cls}" loading="${loading}" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">`;

const metaItems = (article) => {
  const data = localized(article, state.currentLang);
  const readMins = estimateReadTime(data.content);
  const rel = formatRelativeTime(article.publishedAt);
  let publishedText = article.date || "";
  if (rel) {
    publishedText = rel.absolute
      ? rel.absolute
      : t(rel.key).replace("{n}", String(rel.count ?? ""));
  }
  return `
  <span>${icon("clock", { size: 14 })}${escapeHtml(readMins)} ${escapeHtml(t("time.minRead"))}</span>
  <span>${icon("calendar", { size: 14 })}${escapeHtml(publishedText)}</span>`;
};

export function renderHero(article) {
  const hero = document.getElementById("hero-content");
  if (!hero) return;
  if (!article) {
    hero.innerHTML = `<p class="empty-state">${escapeHtml(t("sections.noNews"))}</p>`;
    return;
  }
  const data = localized(article, state.currentLang);
  hero.innerHTML = `
    <div class="hero-card" tabindex="0" role="link" aria-label="${escapeHtml(data.title)}" onclick="navigateToArticle(${article.id})" onkeydown="if(event.key==='Enter')navigateToArticle(${article.id})">
      ${imgTag(article.image, data.title, "hero-image", "eager")}
      ${bookmarkButton(article, { label: t("ui.bookmark"), size: 20 })}
      <div class="hero-overlay">
        <span class="hero-badge">${escapeHtml(t("hero.badge"))}</span>
        <h1 class="hero-title">${escapeHtml(data.title)}</h1>
        <p class="hero-excerpt">${escapeHtml(data.excerpt)}</p>
        <div class="hero-meta">${metaItems(article)}</div>
      </div>
    </div>`;
}

export function renderNewsGrid() {
  const grid = document.getElementById("news-grid");
  if (!grid) return;
  const visible = visibleArticles();
  window.__syncFilterToolbar?.();

  if (visible.length === 0) {
    grid.innerHTML = `<div class="empty-state grid-empty">${icon("search", { size: 28 })}<p>${escapeHtml(t("ui.noResults"))}</p></div>`;
    return;
  }
  grid.innerHTML = visible
    .map((article) => {
      const data = localized(article, state.currentLang);
      return `
      <article class="news-card" tabindex="0" role="link" aria-label="${escapeHtml(data.title)}" onclick="navigateToArticle(${article.id})" onkeydown="if(event.key==='Enter')navigateToArticle(${article.id})">
        <div class="card-image-wrapper">
          ${imgTag(article.image, data.title, "card-image")}
          <span class="card-category">${escapeHtml(t("categories." + article.category))}</span>
          ${bookmarkButton(article, { label: t("ui.bookmark"), size: 17 })}
        </div>
        <div class="card-content">
          <h3 class="card-title">${escapeHtml(data.title)}</h3>
          <p class="card-excerpt">${escapeHtml(data.excerpt)}</p>
          <div class="card-meta">${metaItems(article)}</div>
        </div>
      </article>`;
    })
    .join("");
}

export function renderCategories() {
  const grid = document.getElementById("categories-grid");
  if (!grid) return;
  const all = state.newsData ? [state.newsData.featured, ...(state.newsData.articles || [])] : [];
  const counts = {};
  for (const a of all) if (a) counts[a.category] = (counts[a.category] || 0) + 1;
  const keys = Object.keys(CATEGORY_ICONS).filter((k) => counts[k]);
  if (!keys.length) {
    grid.innerHTML = `<p class="empty-state grid-empty">${escapeHtml(t("sections.noNews"))}</p>`;
    return;
  }
  grid.innerHTML = keys
    .map(
      (key) => `
    <button type="button" class="category-card${state.activeCategory === key ? " active" : ""}" onclick="filterByCategory('${key}')" aria-pressed="${state.activeCategory === key}">
      <span class="category-icon" aria-hidden="true">${icon(CATEGORY_ICONS[key] || "tag", { size: 22 })}</span>
      <span>
        <span class="category-name">${escapeHtml(t("categories." + key))}</span>
        <span class="category-count">${escapeHtml(t("categories.count").replace("{n}", counts[key]))}</span>
      </span>
    </button>`
    )
    .join("");
}

export function filterByCategory(key) {
  state.setActiveCategory(state.activeCategory === key ? null : key);
  renderNewsGrid();
  renderCategories();
  document.getElementById("latest")?.scrollIntoView({ behavior: "smooth" });
}
window.filterByCategory = filterByCategory;
window.__findArticleById = findArticle;
window.__onBookmarksChanged = () => window.__syncFilterToolbar?.();

export function findArticle(id) {
  return findArticlePure(id, state.newsData);
}

export function renderDetailPage(id) {
  const article = findArticle(id);
  if (!article) {
    showHomePage();
    return;
  }
  recordRead(article);
  const data = localized(article, state.currentLang);
  const homeSections = document.getElementById("home-sections");
  const detailPage = document.getElementById("detail-page");
  if (homeSections) homeSections.style.display = "none";
  if (!detailPage) return;
  detailPage.style.display = "block";

  const relatedArticles = (state.newsData?.articles || [])
    .filter((a) => a.category === article.category && a.id !== article.id)
    .slice(0, 3);
  const socialKey = makeArticleKey(article.date, article.id);

  detailPage.innerHTML = `
    <div class="detail-container">
      <div class="detail-header">
        <button class="detail-back" onclick="showHomePage()">
          ${icon("arrow-left", { size: 20 })}
          ${escapeHtml(t("detail.backToHome"))}
        </button>
        <span class="detail-category">${escapeHtml(t("categories." + article.category))}</span>
      </div>
      <div class="detail-hero-image">${imgTag(article.image, data.title, "detail-hero-img", "eager")}</div>
      <div class="detail-body">
        <h1 class="detail-title">${escapeHtml(data.title)}</h1>
        <div class="detail-meta">
          <span>${icon("calendar", { size: 16 })}${escapeHtml(article.date || "")}</span>
          ${metaItems(article)}
        </div>
        ${renderReaderTools(article)}
        <aside class="article-toc hidden" id="article-toc"></aside>
        <div class="detail-content">${buildContentHtml(data.content)}</div>
        ${renderSocialBar(socialKey)}
        ${renderCommentsPanel(socialKey)}
      </div>
      ${
        relatedArticles.length > 0
          ? `<div class="detail-related">
              <h2 class="detail-related-title">${escapeHtml(t("detail.relatedNews"))}</h2>
              <div class="detail-related-grid">
                ${relatedArticles
                  .map((ra) => {
                    const rd = localized(ra, state.currentLang);
                    return `
                  <div class="detail-related-card" tabindex="0" role="link" onclick="navigateToArticle(${ra.id})" onkeydown="if(event.key==='Enter')navigateToArticle(${ra.id})">
                    ${imgTag(ra.image, rd.title, "detail-related-image")}
                    <div class="detail-related-content">
                      <span class="card-category">${escapeHtml(t("categories." + ra.category))}</span>
                      <h3>${escapeHtml(rd.title)}</h3>
                      <p>${escapeHtml(rd.excerpt)}</p>
                    </div>
                  </div>`;
                  })
                  .join("")}
              </div>
            </div>`
          : ""
      }
    </div>`;
  renderArticleToc(detailPage);
  window.__mountSocial?.(socialKey);
  window.__updateReadingProgress?.();
  window.scrollTo({ top: 0, behavior: "instant" });
}

export function showHomePage() {
  const homeSections = document.getElementById("home-sections");
  const detailPage = document.getElementById("detail-page");
  const historyPage = document.getElementById("history-page");
  document.querySelector(".edition-banner")?.remove();
  if (homeSections) homeSections.style.display = "block";
  if (detailPage) detailPage.style.display = "none";
  if (historyPage) historyPage.style.display = "none";
  state.resetToLatest();
  state.setActiveCategory(null);
  if (state.newsData) {
    renderHero(state.newsData.featured);
    renderNewsGrid(state.newsData.articles);
    renderCategories();
  }
  // Only strip the hash when actually leaving a hash route; never clobber
  // in-page anchors (#latest / #categories / #about) via pushState.
  if (window.location.hash.startsWith("#/")) {
    history.pushState("", document.title, window.location.pathname + window.location.search);
  }
}

window.showHomePage = showHomePage;
