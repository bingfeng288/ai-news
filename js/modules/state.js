// ===== State Management =====
function initialLang() {
  try {
    const queryLang = new URLSearchParams(window.location.search).get("lang");
    if (queryLang === "en" || queryLang === "zh") return queryLang;
  } catch (_e) {
    // URLSearchParams unavailable
  }
  return localStorage.getItem("lang") || "en";
}

export let currentLang = initialLang();
export let newsData = null;
export let latestData = null;
export let viewingEdition = null;
export let activeCategory = null;
export let searchQuery = "";
export let selectedDate = null;

export function setActiveCategory(category) {
  activeCategory = category;
}

export function setSearchQuery(query) {
  searchQuery = String(query ?? "").trim();
}

export function setSelectedDate(date) {
  selectedDate = date || null;
}

export function setCurrentLang(lang) {
  currentLang = lang;
  localStorage.setItem("lang", lang);
  document.documentElement.lang = lang;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", lang);
      window.history.replaceState("", document.title, url.pathname + url.search + url.hash);
    }
  } catch (_e) {
    // keep localStorage as the source of truth
  }
}

export function setNewsData(data) {
  newsData = data;
}

export function setLatestData(data) {
  latestData = data;
  newsData = data;
}

export function setViewingEdition(date) {
  viewingEdition = date;
}

export function resetToLatest() {
  if (latestData) {
    newsData = latestData;
    viewingEdition = null;
  }
}

export async function navigateToArticle(id, editionDate) {
  const alreadyLoaded =
    newsData && (newsData.featured?.id === id || newsData.articles?.some((a) => a.id === id));
  if (editionDate && editionDate !== viewingEdition && !alreadyLoaded) {
    const { loadEdition } = await import("./data.js");
    if (!(await loadEdition(editionDate))) return; // edition missing: stay put
  }
  window.location.hash = `#/article/${id}`;
}

window.navigateToArticle = navigateToArticle;
