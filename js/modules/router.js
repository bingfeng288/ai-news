// ===== Routing =====
import * as state from "./state.js";
import { t } from "./i18n-integration.js";
import { renderHero, renderNewsGrid, renderCategories, renderDetailPage, showHomePage } from "./views.js";
import { loadEdition } from "./data.js";
import { escapeHtml, isValidEditionDate, FALLBACK_IMAGE } from "../utils.js";
import { getReadHistory } from "./history.js";
import { getBookmarks } from "./bookmarks.js";
import { icon } from "./icons.js";

export function handleRoute() {
  const hash = window.location.hash;

  if (hash.startsWith("#/article/")) {
    const id = parseInt(hash.split("/")[2]);
    if (!isNaN(id) && state.newsData) {
      renderDetailPage(id);
      return;
    }
  }

  if (hash === "#/history") {
    renderHistoryPage();
    return;
  }

  showHomePage();
}

export async function renderHistoryPage() {
  const historyPage = document.getElementById("history-page");
  if (!historyPage) return;

  const homeSections = document.getElementById("home-sections");
  const detailPage = document.getElementById("detail-page");
  if (homeSections) homeSections.style.display = "none";
  if (detailPage) detailPage.style.display = "none";
  historyPage.style.display = "block";

  let editions = [];
  try {
    const response = await fetch("data/archive/index.json");
    if (response.ok) editions = await response.json();
  } catch (_e) {
    // archive index unavailable
  }

  const readHistory = getReadHistory();
  const bookmarks = getBookmarks();

  historyPage.innerHTML = `
    <div class="history-page">
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">${escapeHtml(t("history.title"))}</h2>
        </div>

        <div class="history-section">
          <h3 class="history-section-title">${escapeHtml(t("history.pastEditions"))}</h3>
          ${
            editions.length > 0
              ? `<div class="edition-grid">
                  ${editions
                    .map(
                      (ed) => `
                    <div class="edition-card" onclick="loadEdition('${escapeHtml(ed.date)}')">
                      <div class="edition-card-header">
                        <span class="edition-date">${escapeHtml(ed.date)}</span>
                        <span class="edition-count">${escapeHtml(t("history.editionArticles").replace("{n}", ed.count ?? 0))}</span>
                      </div>
                      <button type="button" class="edition-view-btn">${escapeHtml(t("history.viewEdition"))}</button>
                    </div>
                  `
                    )
                    .join("")}
                </div>`
              : `<p class="history-empty">${escapeHtml(t("history.emptyEditions"))}</p>`
          }
        </div>

        <div class="history-section">
          <h3 class="history-section-title">${icon("bookmark", { size: 18 })} ${escapeHtml(t("bookmarks.title"))}</h3>
          ${
            bookmarks.length > 0
              ? `<div class="history-grid">
                  ${bookmarks
                    .map(
                      (b) => `
                    <div class="history-card" tabindex="0" role="link" onclick="navigateToArticle(${b.id}, '${escapeHtml(b.date || "")}')" onkeydown="if(event.key==='Enter')navigateToArticle(${b.id}, '${escapeHtml(b.date || "")}')">
                      <img src="${escapeHtml(b.image || FALLBACK_IMAGE)}" alt="${escapeHtml(b.title)}" class="history-card-image" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
                      <div class="history-card-content">
                        <span class="card-category">${escapeHtml(t("categories." + b.category))}</span>
                        <h4>${escapeHtml(b.title)}</h4>
                        <p>${escapeHtml(b.excerpt)}</p>
                        <span class="history-card-date">${b.date || ""}</span>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>
                <button type="button" class="history-clear-btn" onclick="window.clearBookmarks(); window.renderHistoryPage();">${escapeHtml(t("bookmarks.clear"))}</button>`
              : `<p class="history-empty">${escapeHtml(t("bookmarks.empty"))}</p>`
          }
        </div>

        <div class="history-section">
          <h3 class="history-section-title">${icon("history", { size: 18 })} ${escapeHtml(t("history.recentlyRead"))}</h3>
          ${
            readHistory.length > 0
              ? `<div class="history-grid">
                  ${readHistory
                    .map(
                      (h) => `
                    <div class="history-card" tabindex="0" role="link" onclick="navigateToArticle(${h.id}, '${escapeHtml(h.date || "")}')" onkeydown="if(event.key==='Enter')navigateToArticle(${h.id}, '${escapeHtml(h.date || "")}')">
                      <img src="${escapeHtml(h.image || FALLBACK_IMAGE)}" alt="${escapeHtml(h.title)}" class="history-card-image" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">
                      <div class="history-card-content">
                        <span class="card-category">${escapeHtml(t("categories." + h.category))}</span>
                        <h4>${escapeHtml(h.title)}</h4>
                        <p>${escapeHtml(h.excerpt)}</p>
                        <span class="history-card-date">${h.date || ""}</span>
                      </div>
                    </div>
                  `
                    )
                    .join("")}
                </div>
                <button type="button" class="history-clear-btn" onclick="clearReadHistory(); renderHistoryPage();">${escapeHtml(t("history.clearHistory"))}</button>`
              : `<p class="history-empty">${escapeHtml(t("history.emptyHistory"))}</p>`
          }
        </div>
      </div>
    </div>
  `;

  window.scrollTo({ top: 0, behavior: "instant" });
}

export async function handleLoadEdition(date) {
  if (!isValidEditionDate(date)) return;
  const data = await loadEdition(date);
  if (!data) return;

  const homeSections = document.getElementById("home-sections");
  const detailPage = document.getElementById("detail-page");
  const historyPage = document.getElementById("history-page");
  if (homeSections) homeSections.style.display = "block";
  if (detailPage) detailPage.style.display = "none";
  if (historyPage) historyPage.style.display = "none";

  state.setSelectedDate(date);
  renderHero(data.featured);
  renderNewsGrid(data.articles);
  renderCategories();

  document.querySelector(".edition-banner")?.remove();
  const hero = document.getElementById("hero-content");
  if (hero) {
    const banner = document.createElement("div");
    banner.className = "edition-banner";
    banner.innerHTML = `
      <span>${escapeHtml(t("history.viewingEdition"))} ${escapeHtml(date)}</span>
      <button type="button" class="edition-banner-btn" onclick="backToLatest()">${escapeHtml(t("history.backToLatest"))}</button>
    `;
    hero.parentNode.insertBefore(banner, hero);
  }

  window.scrollTo({ top: 0, behavior: "instant" });
}

export function backToLatest() {
  if (!state.latestData) return;
  state.resetToLatest();
  state.setSelectedDate(null);

  const banner = document.querySelector(".edition-banner");
  if (banner) banner.remove();

  renderHero(state.newsData.featured);
  renderNewsGrid(state.newsData.articles);
  renderCategories();
}

window.loadEdition = handleLoadEdition;
window.backToLatest = backToLatest;
window.renderHistoryPage = renderHistoryPage;
