// ===== i18n Integration =====
import * as state from "./state.js";

function lookup(key, lang) {
  let value = window.translations?.[lang];
  for (const k of key.split(".")) {
    value = value?.[k];
  }
  return typeof value === "string" && value ? value : "";
}

export function t(key) {
  // If the current-language dictionary is stale (CDN cache), fall back to the
  // other language before ever exposing a raw "auth.xxx" key to the user.
  const fallbackLang = state.currentLang === "zh" ? "en" : "zh";
  return (
    lookup(key, state.currentLang) ||
    lookup(key, fallbackLang) ||
    lookup(key, "en") ||
    lookup(key, "zh") ||
    key
  );
}

export function updateContent() {
  document.documentElement.lang = state.currentLang;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const text = t(key);
    if (text) el.textContent = text;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    const text = t(key);
    if (text) el.placeholder = text;
  });

  // Trigger re-render callback (wired by app.js)
  if (window.__rerenderCallback) {
    window.__rerenderCallback();
  }
}

export function toggleLanguage() {
  const newLang = state.currentLang === "en" ? "zh" : "en";
  state.setCurrentLang(newLang);
  updateContent();
  updateLangButton();
}

export function updateLangButton() {
  const langBtn = document.getElementById("lang-toggle");
  if (langBtn) {
    langBtn.textContent = state.currentLang === "en" ? "中文" : "EN";
  }
}
