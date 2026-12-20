// ===== State Management =====
export let currentLang = localStorage.getItem("lang") || "en";
export let newsData = null;
export let latestData = null;
export let viewingEdition = null;
export let activeCategory = null;

export function setActiveCategory(category) {
  activeCategory = category;
}

export function setCurrentLang(lang) {
  currentLang = lang;
  localStorage.setItem("lang", lang);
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
