// ===== Social widget: comments, likes and shares (SPA + static article pages) =====
import {
  isValidArticleKey,
  articleKeyFromPath,
  maskAuthor,
  validateCommentBody,
  isAllowedChannel,
  shareUrl,
  applyLikeToggle,
  sortComments,
  formatCommentTime,
  isSchemaMissingError,
} from "./social-core.js";
import { icon } from "./icons.js";
import { escapeHtml } from "../utils.js";

const FALLBACK = {
  en: { title: "Discussion", like: "Like", liked: "Liked", comment: "Comment", share: "Share" },
  zh: { title: "评论讨论", like: "点赞", liked: "已赞", comment: "评论", share: "转发" },
};

const getClient = () => {
  if (window.supabaseClient) return window.supabaseClient;
  const cfg = { ...(window.__PUBLIC_CONFIG__ || {}), ...(window.__APP_CONFIG__ || {}) };
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && typeof window.supabase !== "undefined") {
    window.supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return window.supabaseClient;
  }
  return null;
};

const currentLang = () => {
  const queryLang = new URLSearchParams(window.location.search).get("lang");
  const lang = window.__currentLang || queryLang || localStorage.getItem("lang") || document.documentElement.lang || "en";
  return lang === "zh" ? "zh" : "en";
};

const st = (key, vars = {}) => {
  const lang = currentLang();
  const keys = key.split(".");
  let value = window.translations?.[lang];
  for (const k of keys) value = value?.[k];
  let text = value || FALLBACK[lang]?.[keys[keys.length - 1]] || key;
  for (const [k, v] of Object.entries(vars)) text = String(text).replaceAll(`{${k}}`, String(v));
  return text;
};

const cache = new Map();
let activeKey = "";
let initialized = false;

const getState = (key) => {
  if (!cache.has(key)) {
    cache.set(key, {
      key,
      liked: false,
      counts: { likes: 0, comments: 0, shares: 0 },
      comments: [],
      loading: true,
      unavailable: false,
      error: "",
      shareOpen: false,
      submitting: false,
    });
  }
  return cache.get(key);
};

const currentPageUrl = () => {
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  return canonical || window.location.href;
};

const renderCommentItem = (c) => {
  const t = formatCommentTime(c.created_at);
  const when = t.key ? st(t.key, { n: t.count }) : t.absolute;
  const mine = Boolean(window.currentUser && window.currentUser.id === c.user_id);
  // user_id is enforced by RLS and never exposes an email address.
  const identity = c.user_id || "";
  return `
    <li class="social-comment" data-comment-id="${escapeHtml(c.id)}">
      <div class="social-avatar" aria-hidden="true">${escapeHtml(maskAuthor(identity).slice(0, 1).toUpperCase())}</div>
      <div class="social-comment-body">
        <div class="social-comment-head">
          <span class="social-author">${escapeHtml(maskAuthor(identity))}</span>
          <time class="social-time" datetime="${escapeHtml(c.created_at || "")}">${escapeHtml(when)}</time>
          ${mine ? `<button type="button" class="social-delete" data-social-action="delete-comment" data-comment-id="${escapeHtml(c.id)}" aria-label="${escapeHtml(st("social.delete"))}">${icon("trash", { size: 14 })}</button>` : ""}
        </div>
        <p class="social-comment-text">${escapeHtml(c.body)}</p>
      </div>
    </li>`;
};

export function renderSocialBar(articleKey) {
  if (!isValidArticleKey(articleKey)) return "";
  return `
    <section class="social-bar" id="social-bar" data-social-article-key="${escapeHtml(articleKey)}" aria-label="${escapeHtml(st("social.title"))}">
      <button type="button" class="social-action" data-social-action="like" aria-pressed="false" data-clarity-mask="true">
        ${icon("heart", { size: 18 })} <span class="social-label">${escapeHtml(st("social.like"))}</span>
        <span class="social-count" data-social-count="likes">0</span>
      </button>
      <button type="button" class="social-action" data-social-action="scroll-comments" data-clarity-mask="true">
        ${icon("message", { size: 18 })} <span class="social-label">${escapeHtml(st("social.comment"))}</span>
        <span class="social-count" data-social-count="comments">0</span>
      </button>
      <div class="social-share-wrap">
        <button type="button" class="social-action" data-social-action="toggle-share" aria-expanded="false" aria-controls="social-share-menu" data-clarity-mask="true">
          ${icon("share", { size: 18 })} <span class="social-label">${escapeHtml(st("social.share"))}</span>
          <span class="social-count" data-social-count="shares">0</span>
        </button>
        <div class="social-share-menu hidden" id="social-share-menu" role="menu" aria-label="${escapeHtml(st("social.shareTitle"))}">
          <div class="social-share-title">${escapeHtml(st("social.shareTitle"))}</div>
          <button type="button" role="menuitem" data-social-action="share" data-channel="copy">${icon("link", { size: 16 })} ${escapeHtml(st("social.copyLink"))}</button>
          ${typeof navigator !== "undefined" && typeof navigator.share === "function" ? `<button type="button" role="menuitem" data-social-action="share" data-channel="native">${icon("share", { size: 16 })} ${escapeHtml(st("social.nativeShare"))}</button>` : ""}
          <a role="menuitem" target="_blank" rel="noopener noreferrer" data-social-action="share" data-channel="x">${escapeHtml(st("social.onX"))}</a>
          <a role="menuitem" target="_blank" rel="noopener noreferrer" data-social-action="share" data-channel="weibo">${escapeHtml(st("social.onWeibo"))}</a>
          <a role="menuitem" target="_blank" rel="noopener noreferrer" data-social-action="share" data-channel="linkedin">${escapeHtml(st("social.onLinkedIn"))}</a>
          <a role="menuitem" data-social-action="share" data-channel="email">${icon("mail", { size: 16 })} ${escapeHtml(st("social.viaEmail"))}</a>
        </div>
      </div>
      <span class="social-feedback" id="social-feedback" role="status" aria-live="polite"></span>
    </section>`;
}

export function renderCommentsPanel(articleKey) {
  if (!isValidArticleKey(articleKey)) return "";
  return `
    <section class="social-comments" id="social-comments" data-social-article-key="${escapeHtml(articleKey)}" aria-label="${escapeHtml(st("social.title"))}">
      <h2 class="social-comments-title">${icon("message", { size: 20 })} ${escapeHtml(st("social.title"))}
        <span class="social-comments-count" data-social-count="comments">0</span>
      </h2>
      <div class="social-notice hidden" id="social-notice" role="status"></div>
      ${document.getElementById("social-widget") ? `<div class="social-auth-hint${window.currentUser ? " hidden" : ""}" id="social-auth-hint"><a href="${escapeHtml(new URL(currentPageUrl()).origin)}/?auth=login">${escapeHtml(st("auth.login"))}</a> · ${escapeHtml(st("social.loginToComment"))}</div>` : ""}
      <form class="social-form" data-social-form="${escapeHtml(articleKey)}">
        <label class="sr-only" for="social-comment-input">${escapeHtml(st("social.placeholder"))}</label>
        <textarea id="social-comment-input" class="social-input" name="body" rows="3" maxlength="1000" placeholder="${escapeHtml(st("social.placeholder"))}" data-clarity-mask="true"></textarea>
        <div class="social-form-foot">
          <span class="social-form-hint" id="social-form-hint"></span>
          <button type="submit" class="social-submit" data-social-submit>${icon("send", { size: 15 })} ${escapeHtml(st("social.submit"))}</button>
        </div>
      </form>
      <ul class="social-comment-list" id="social-comment-list"></ul>
    </section>`;
}

function findHost(key, selector) {
  return Array.from(document.querySelectorAll(selector)).find((el) => el.getAttribute("data-social-article-key") === key) || null;
}

function paint(key) {
  const s = getState(key);
  const bar = findHost(key, ".social-bar");
  const panel = findHost(key, ".social-comments");

  if (bar) {
    bar.querySelectorAll('[data-social-count="likes"]').forEach((n) => (n.textContent = String(s.counts.likes)));
    bar.querySelectorAll('[data-social-count="comments"]').forEach((n) => (n.textContent = String(s.counts.comments)));
    bar.querySelectorAll('[data-social-count="shares"]').forEach((n) => (n.textContent = String(s.counts.shares)));
    const likeBtn = bar.querySelector('[data-social-action="like"]');
    if (likeBtn) {
      likeBtn.setAttribute("aria-pressed", String(s.liked));
      likeBtn.classList.toggle("active", s.liked);
      likeBtn.innerHTML = `${icon(s.liked ? "heart-filled" : "heart", { size: 18 })} <span class="social-label">${escapeHtml(st(s.liked ? "social.liked" : "social.like"))}</span> <span class="social-count" data-social-count="likes">${s.counts.likes}</span>`;
    }
    const menu = bar.querySelector("#social-share-menu");
    const shareBtn = bar.querySelector('[data-social-action="toggle-share"]');
    menu?.classList.toggle("hidden", !s.shareOpen);
    shareBtn?.setAttribute("aria-expanded", String(s.shareOpen));
  }

  if (panel) {
    panel.querySelectorAll('[data-social-count="comments"]').forEach((n) => (n.textContent = String(s.counts.comments)));
    const list = panel.querySelector("#social-comment-list");
    if (list) {
      if (s.loading) {
        list.innerHTML = `<li class="social-empty">…</li>`;
      } else if (s.unavailable) {
        list.innerHTML = `<li class="social-empty">${escapeHtml(st("social.unavailable"))}</li>`;
      } else if (s.comments.length === 0) {
        list.innerHTML = `<li class="social-empty">${escapeHtml(st("social.empty"))}</li>`;
      } else {
        list.innerHTML = s.comments.map(renderCommentItem).join("");
      }
    }
    const authHint = panel.querySelector("#social-auth-hint");
    authHint?.classList.toggle("hidden", Boolean(window.currentUser));
    const notice = panel.querySelector("#social-notice");
    if (notice) {
      const msg = s.error || (s.unavailable ? st("social.unavailable") : "");
      notice.textContent = msg;
      notice.classList.toggle("hidden", !msg);
    }
    const submit = panel.querySelector("[data-social-submit]");
    if (submit) {
      submit.disabled = s.submitting || s.unavailable;
      submit.innerHTML = `${icon("send", { size: 15 })} ${escapeHtml(st(s.submitting ? "social.submitting" : "social.submit"))}`;
    }
  }
}

function feedback(message) {
  const el = document.getElementById("social-feedback");
  if (el) el.textContent = message;
}

async function loadSocial(key) {
  const s = getState(key);
  const client = getClient();
  if (!client) {
    s.loading = false;
    s.unavailable = true;
    paint(key);
    return;
  }
  s.loading = true;
  s.error = "";
  paint(key);
  try {
    const { data: statsRows, error: statsError } = await client.rpc("article_social_stats", { p_keys: [key] });
    if (statsError) throw statsError;
    const row = Array.isArray(statsRows) ? statsRows[0] : null;
    s.counts = {
      likes: Number(row?.likes || 0),
      comments: Number(row?.comments || 0),
      shares: Number(row?.shares || 0),
    };
    const [likeRes, commentRes] = await Promise.all([
      window.currentUser
        ? client.from("article_likes").select("article_key").eq("article_key", key).eq("user_id", window.currentUser.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      client.from("comments").select("id,article_key,user_id,body,created_at").eq("article_key", key).order("created_at", { ascending: false }).limit(100),
    ]);
    if (likeRes.error) throw likeRes.error;
    if (commentRes.error) throw commentRes.error;
    s.liked = Boolean(likeRes.data);
    s.comments = sortComments(commentRes.data || []);
    s.loading = false;
    s.unavailable = false;
  } catch (err) {
    s.loading = false;
    s.unavailable = isSchemaMissingError(err);
    s.error = s.unavailable ? "" : st("social.errorGeneric");
    console.warn("Social load failed:", err?.message || err);
  }
  paint(key);
}

export function mountSocial(key) {
  const resolved = key || document.querySelector("[data-social-article-key]")?.getAttribute("data-social-article-key") || articleKeyFromPath(window.location.pathname);
  if (!resolved) return;
  activeKey = resolved;
  loadSocial(resolved);
}

async function toggleLike() {
  const key = activeKey;
  const s = getState(key);
  if (!window.currentUser) {
    feedback(st("social.loginToLike"));
    window.openAuthModal?.("login");
    return;
  }
  const client = getClient();
  if (!client || s.unavailable) return;
  const prev = { liked: s.liked, counts: { ...s.counts } };
  const next = applyLikeToggle(prev, !prev.liked);
  s.liked = next.liked;
  s.counts.likes = next.count;
  paint(key);
  const res = next.liked
    ? await client.from("article_likes").insert({ article_key: key, user_id: window.currentUser.id })
    : await client.from("article_likes").delete().eq("article_key", key).eq("user_id", window.currentUser.id);
  if (res.error) {
    s.liked = prev.liked;
    s.counts.likes = prev.counts.likes;
    s.error = st("social.errorGeneric");
    paint(key);
    console.warn("Like failed:", res.error.message);
  }
}

async function recordShare(channel) {
  if (!isAllowedChannel(channel)) return;
  const key = activeKey;
  const s = getState(key);
  const client = getClient();
  if (!client || s.unavailable) return;
  const { error } = await client.from("article_shares").insert({ article_key: key, channel });
  if (!error) {
    s.counts.shares += 1;
    paint(key);
  }
}

async function doShare(channel) {
  const key = activeKey;
  const s = getState(key);
  const url = currentPageUrl();
  const title = document.title || "AI News";
  s.shareOpen = false;
  paint(key);

  if (channel === "native" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url });
      await recordShare("native");
    } catch (_e) {
      // user cancelled — do not count
    }
    return;
  }
  if (channel === "copy") {
    try {
      await navigator.clipboard.writeText(url);
      feedback(st("social.copied"));
      await recordShare("copy");
    } catch (_e) {
      feedback(st("social.copyFailed"));
    }
    return;
  }
  if (!isAllowedChannel(channel)) return;
  const target = shareUrl(channel, url, title);
  if (channel === "email") {
    window.location.href = target;
  } else {
    window.open(target, "_blank", "noopener,noreferrer");
  }
  await recordShare(channel);
}

async function submitComment(form) {
  const key = activeKey;
  const s = getState(key);
  const input = form.querySelector("#social-comment-input");
  const check = validateCommentBody(input?.value);
  if (!check.ok) {
    feedback(st(check.reason === "too_long" ? "social.errorTooLong" : "social.errorEmpty"));
    return;
  }
  if (!window.currentUser) {
    feedback(st("social.loginToComment"));
    window.openAuthModal?.("register");
    return;
  }
  const client = getClient();
  if (!client || s.unavailable) return;
  s.submitting = true;
  s.error = "";
  paint(key);
  const { error } = await client.from("comments").insert({
    article_key: key,
    user_id: window.currentUser.id,
    body: check.value,
    language: currentLang(),
  });
  s.submitting = false;
  if (error) {
    s.error = st("social.errorGeneric");
    paint(key);
    console.warn("Comment failed:", error.message);
    return;
  }
  if (input) input.value = "";
  await loadSocial(key);
}

async function deleteComment(id) {
  const key = activeKey;
  const s = getState(key);
  const client = getClient();
  if (!client || !window.currentUser) return;
  if (!window.confirm(st("social.delete"))) return;
  const { error } = await client.from("comments").delete().eq("id", id).eq("user_id", window.currentUser.id);
  if (error) {
    s.error = st("social.errorGeneric");
    paint(key);
    return;
  }
  await loadSocial(key);
  feedback(st("social.deleted"));
}

export function initSocialWidget() {
  if (initialized) return;
  initialized = true;

  document.addEventListener("click", async (e) => {
    const actionEl = e.target.closest("[data-social-action]");
    if (!actionEl && !e.target.closest(".social-share-wrap")) {
      const s = getState(activeKey);
      if (s.shareOpen) {
        s.shareOpen = false;
        paint(activeKey);
      }
    }
    if (!actionEl) return;
    const action = actionEl.getAttribute("data-social-action");
    if (action === "like") {
      e.preventDefault();
      await toggleLike();
    } else if (action === "scroll-comments") {
      e.preventDefault();
      document.getElementById("social-comments")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (action === "toggle-share") {
      e.preventDefault();
      const s = getState(activeKey);
      s.shareOpen = !s.shareOpen;
      paint(activeKey);
    } else if (action === "share") {
      e.preventDefault();
      await doShare(actionEl.getAttribute("data-channel"));
    } else if (action === "delete-comment") {
      e.preventDefault();
      await deleteComment(actionEl.getAttribute("data-comment-id"));
    }
  });

  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-social-form]");
    if (!form) return;
    e.preventDefault();
    await submitComment(form);
  });

  window.__mountSocial = mountSocial;
  window.__onAuthChanged = () => {
    if (activeKey) loadSocial(activeKey);
  };

  const staticHost = document.getElementById("social-widget");
  if (staticHost) {
    const key = staticHost.getAttribute("data-social-article-key") || articleKeyFromPath(window.location.pathname);
    if (key) {
      staticHost.innerHTML = `${renderSocialBar(key)}${renderCommentsPanel(key)}`;
      mountSocial(key);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSocialWidget);
} else {
  initSocialWidget();
}
