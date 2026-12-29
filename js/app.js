// ===== Main Application Entry Point =====
import { initTheme, toggleTheme, updateThemeIcon, watchSystemTheme } from "./modules/theme.js";
import { toggleLanguage, updateLangButton, updateContent } from "./modules/i18n-integration.js";
import { renderHero, renderNewsGrid, renderCategories, renderDetailPage } from "./modules/views.js";
import { loadNews } from "./modules/data.js";
import { handleRoute } from "./modules/router.js";
import { initAuthUI, renderNewsletterSection, openAuthModal, refreshAuthModalLabels } from "./modules/auth-ui.js";
import {
  renderFilterToolbar,
  initFilterToolbar,
  syncToolbarState,
  getEditions,
} from "./modules/filters.js";
import { initReaderTools, initReadingProgress } from "./modules/reader.js";
import * as state from "./modules/state.js";

window.__syncFilterToolbar = syncToolbarState;

// Wire up re-render callback for i18n
window.__rerenderCallback = () => {
  // The newsletter/subscription block is generated dynamically by
  // renderNewsletterSection(), so [data-i18n] does not cover it.
  // Re-render it here or it keeps the previous language until reload.
  renderNewsletterSection();
  refreshAuthModalLabels();
  renderFilterToolbar({ editions: getEditions() });

  if (state.newsData) {
    renderHero(state.newsData.featured);
    renderNewsGrid();
    renderCategories();

    const hash = window.location.hash;
    if (hash.startsWith("#/article/")) {
      const id = parseInt(hash.split("/")[2]);
      if (!isNaN(id)) {
        renderDetailPage(id);
      }
    }

    const historyPage = document.getElementById("history-page");
    if (historyPage && historyPage.style.display !== "none") {
      window.renderHistoryPage();
    }
  }
};

async function loadEditions() {
  try {
    const response = await fetch("data/archive/index.json");
    return response.ok ? await response.json() : [];
  } catch (_e) {
    return [];
  }
}

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  updateThemeIcon();
  updateLangButton();
  updateContent();
  initReaderTools();
  const updateReadingProgress = initReadingProgress();
  if (updateReadingProgress) window.__updateReadingProgress = updateReadingProgress;

  loadNews().then(async () => {
    handleRoute();
    const editions = await loadEditions();
    renderFilterToolbar({ editions });
    initFilterToolbar({
      editions,
      onFeedChange: () => {
        renderNewsGrid();
        renderCategories();
      },
      onDateChange: (date) => {
        if (date) window.loadEdition(date);
        else window.backToLatest();
        window.__syncFilterToolbar?.();
      },
    });
  });

  watchSystemTheme();
  initMobileMenu();
  // Register UI callbacks before auth bootstrap so recovery/error hooks are never missed.
  initAuthUI();
  if (typeof window.initAuth === "function") window.initAuth();

  // Static article pages link back here with ?auth=login to enable comments/likes.
  const authParam = new URLSearchParams(window.location.search).get("auth");
  if (authParam === "login" || authParam === "register") {
    openAuthModal(authParam);
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("auth");
    history.replaceState("", document.title, cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
  }

  document.getElementById("theme-toggle")?.addEventListener("click", toggleTheme);
  document.getElementById("lang-toggle")?.addEventListener("click", toggleLanguage);

  window.addEventListener("scroll", () => {
    const navbar = document.querySelector(".navbar");
    if (navbar) {
      if (window.scrollY > 20) {
        navbar.style.boxShadow = "0 4px 20px var(--shadow)";
      } else {
        navbar.style.boxShadow = "none";
      }
    }
  });

  window.addEventListener("hashchange", () => {
    document.querySelector(".nav-links")?.classList.remove("mobile-open");
    document.getElementById("mobile-menu")?.classList.remove("active");
    handleRoute();
    window.__syncFilterToolbar?.();
  });

  const historyLink = document.querySelector('.nav-links a[href="#/history"]');
  if (historyLink) {
    historyLink.addEventListener("click", function (e) {
      e.preventDefault();
      window.renderHistoryPage();
      window.location.hash = "#/history";
    });
  }
});

function initMobileMenu() {
  const menuBtn = document.getElementById("mobile-menu");
  const navLinks = document.querySelector(".nav-links");
  if (!menuBtn || !navLinks) return;

  menuBtn.addEventListener("click", () => {
    navLinks.classList.toggle("mobile-open");
    menuBtn.classList.toggle("active");
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("mobile-open");
      menuBtn.classList.remove("active");
    });
  });
}
