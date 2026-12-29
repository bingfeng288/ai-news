// ===== Reading experience: progress, font scale, TOC, back-to-top =====
import { t } from "./i18n-integration.js";
import { icon } from "./icons.js";
import { bookmarkButton } from "./bookmarks.js";
import { clampFontScale, readingProgress, buildArticleToc } from "./search-utils.js";
import { escapeHtml } from "../utils.js";

const FONT_KEY = "ai-news-font-scale";
const FONT_STEP = 0.1;

export function getFontScale() {
  try {
    return clampFontScale(localStorage.getItem(FONT_KEY));
  } catch (_e) {
    return 1;
  }
}

export function setFontScale(value) {
  const scale = clampFontScale(value);
  try {
    localStorage.setItem(FONT_KEY, String(scale));
  } catch (_e) {
    // ignore
  }
  applyFontScale(scale);
  return scale;
}

export function applyFontScale(scale = getFontScale()) {
  document.documentElement.style.setProperty("--reader-scale", String(clampFontScale(scale)));
}

export function renderReaderTools(article) {
  const scale = getFontScale();
  return `
    <div class="reader-tools" role="toolbar" aria-label="${escapeHtml(t("reader.title"))}">
      <div class="reader-tools-group">
        <span class="reader-tools-label">${icon("font", { size: 16 })} ${escapeHtml(t("reader.fontSize"))}</span>
        <button type="button" class="btn btn-icon btn-sm" data-font-step="-${FONT_STEP}" aria-label="${escapeHtml(t("reader.decreaseFont"))}">A−</button>
        <span class="reader-scale-value" id="reader-scale-value">${Math.round(scale * 100)}%</span>
        <button type="button" class="btn btn-icon btn-sm" data-font-step="${FONT_STEP}" aria-label="${escapeHtml(t("reader.increaseFont"))}">A+</button>
      </div>
      <div class="reader-tools-group">
        ${bookmarkButton(article, { label: t("ui.bookmark"), size: 17 })}
        <button type="button" class="btn btn-secondary btn-sm" id="share-article-btn">${icon("share", { size: 16 })} ${escapeHtml(t("reader.share"))}</button>
        <span class="reader-feedback" id="reader-feedback" role="status" aria-live="polite"></span>
      </div>
    </div>`;
}

/** Annotate article paragraphs and render the interactive table of contents. */
export function renderArticleToc(container) {
  if (!container) return [];
  const content = container.querySelector(".detail-content");
  if (!content) return [];
  const { html, items } = buildArticleToc(content.innerHTML, 4);
  content.innerHTML = html;
  const tocHost = container.querySelector("#article-toc");
  if (tocHost) {
    if (items.length === 0) {
      tocHost.classList.add("hidden");
    } else {
      tocHost.classList.remove("hidden");
      tocHost.innerHTML = `
        <div class="toc-title">${icon("list", { size: 16 })} ${escapeHtml(t("reader.toc"))}</div>
        <ol class="toc-list">
          ${items.map((i) => `<li><a href="#${i.id}" data-toc-id="${i.id}">${escapeHtml(i.label)}</a></li>`).join("")}
        </ol>`;
    }
  }
  return items;
}

export function initReaderTools() {
  applyFontScale();

  document.addEventListener("click", async (e) => {
    const stepBtn = e.target.closest("[data-font-step]");
    if (stepBtn) {
      const next = setFontScale(getFontScale() + Number(stepBtn.getAttribute("data-font-step")));
      const value = document.getElementById("reader-scale-value");
      if (value) value.textContent = `${Math.round(next * 100)}%`;
      return;
    }
    if (e.target.closest("#share-article-btn")) {
      const shareToggle = document.querySelector('[data-social-action="toggle-share"]');
      if (shareToggle) {
        shareToggle.click();
        shareToggle.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const feedback = document.getElementById("reader-feedback");
      try {
        await navigator.clipboard.writeText(window.location.href);
        if (feedback) feedback.textContent = t("reader.copied");
      } catch (_e) {
        if (feedback) feedback.textContent = t("reader.copyFailed");
      }
      return;
    }
    const tocLink = e.target.closest("[data-toc-id]");
    if (tocLink) {
      e.preventDefault();
      document.getElementById(tocLink.getAttribute("data-toc-id"))?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

export function initReadingProgress() {
  const bar = document.getElementById("reading-progress");
  const topBtn = document.getElementById("back-to-top");
  if (!bar && !topBtn) return;

  const update = () => {
    const detail = document.getElementById("detail-page");
    const isDetail = detail && detail.style.display !== "none";
    if (bar) {
      bar.style.width = isDetail
        ? `${readingProgress(window.scrollY, document.documentElement.scrollHeight, window.innerHeight)}%`
        : "0%";
    }
    if (topBtn) topBtn.classList.toggle("visible", window.scrollY > 400);
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update, { passive: true });
  topBtn?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  update();
  return update;
}
