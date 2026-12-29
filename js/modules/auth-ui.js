// ===== Auth UI =====
import { t } from "./i18n-integration.js";
import { escapeHtml } from "../utils.js";

let authMode = "login";
let rememberedEmail = "";

function getEl(id) {
  return document.getElementById(id);
}

function setVisible(el, visible) {
  if (el) el.style.display = visible ? "" : "none";
}

function setMessages(errorText = "", successText = "") {
  const errorEl = getEl("auth-error");
  const successEl = getEl("auth-success");
  if (errorEl) {
    errorEl.textContent = errorText;
    errorEl.style.display = errorText ? "block" : "none";
  }
  if (successEl) {
    successEl.textContent = successText;
    successEl.style.display = successText ? "block" : "none";
  }
}

/** Map Supabase reset errors to an actionable message instead of login's "invalid credentials". */
function resetErrorMessage(error) {
  const raw = `${error?.message || ""} ${error?.error_description || ""} ${error?.error || ""} ${error?.code || ""}`.toLowerCase();
  console.warn("Password reset request failed:", error?.status || "", error?.message || error?.error || "");
  if (
    error?.status === 429 ||
    /rate.?limit|too many|only request this after|seconds|over_email_send/.test(raw)
  ) {
    return t("auth.errorRateLimited");
  }
  if (/invalid format|invalid email|valid email address/.test(raw)) {
    return t("auth.errorInvalidEmail");
  }
  return t("auth.errorResetFailed");
}

function renderAuthModal({ preserveMessages = false } = {}) {
  const title = getEl("auth-modal-title");
  const submitBtn = getEl("auth-submit-btn");
  const switchText = getEl("auth-switch-text");
  const switchLink = getEl("auth-switch-link");
  const emailInput = getEl("auth-email");
  const passwordInput = getEl("auth-password");
  const confirmInput = getEl("auth-confirm-password");
  const passwordLabel = getEl("auth-password-label");
  const forgotLink = getEl("auth-forgot-link");
  const hint = getEl("auth-hint");

  if (!title || !submitBtn || !emailInput || !passwordInput) return;

  const isLogin = authMode === "login";
  const isRegister = authMode === "register";
  const isReset = authMode === "reset";
  const isUpdate = authMode === "update";

  if (!preserveMessages) setMessages();
  emailInput.value = rememberedEmail;
  emailInput.readOnly = isUpdate;
  passwordInput.value = "";
  if (confirmInput) confirmInput.value = "";

  setVisible(getEl("auth-password-field"), !isReset);
  setVisible(getEl("auth-confirm-field"), isUpdate);
  setVisible(getEl("auth-forgot-row"), isLogin);
  setVisible(getEl("auth-switch-row"), !isUpdate);
  setVisible(hint, isReset || isUpdate);

  passwordInput.required = !isReset;
  passwordInput.autocomplete = isUpdate ? "new-password" : "current-password";
  passwordInput.minLength = 6;
  if (confirmInput) {
    confirmInput.required = isUpdate;
    confirmInput.minLength = 6;
  }

  if (passwordLabel) {
    const labelKey = isUpdate ? "auth.newPassword" : "auth.password";
    passwordLabel.textContent = t(labelKey);
    passwordLabel.setAttribute("data-i18n", labelKey);
  }

  if (hint) hint.textContent = isReset ? t("auth.resetHint") : isUpdate ? t("auth.updateHint") : "";
  if (forgotLink) {
    forgotLink.textContent = t("auth.forgotPassword");
    forgotLink.setAttribute("data-i18n", "auth.forgotPassword");
  }

  if (isLogin) {
    title.textContent = t("auth.loginTitle");
    submitBtn.textContent = t("auth.loginAction");
    submitBtn.disabled = false;
    if (switchText) switchText.textContent = t("auth.noAccount");
    if (switchLink) switchLink.textContent = t("auth.register");
  } else if (isRegister) {
    title.textContent = t("auth.registerTitle");
    submitBtn.textContent = t("auth.registerAction");
    submitBtn.disabled = false;
    if (switchText) switchText.textContent = t("auth.hasAccount");
    if (switchLink) switchLink.textContent = t("auth.login");
  } else if (isReset) {
    title.textContent = t("auth.resetTitle");
    submitBtn.textContent = t("auth.resetAction");
    submitBtn.disabled = false;
    if (switchText) switchText.textContent = "";
    if (switchLink) switchLink.textContent = t("auth.backToLogin");
  } else {
    title.textContent = t("auth.updateTitle");
    submitBtn.textContent = t("auth.updateAction");
    submitBtn.disabled = false;
  }
}

export function updateAuthUI() {
  const authBtn = document.getElementById("auth-btn");
  const userMenu = document.getElementById("user-menu");
  if (!authBtn || !userMenu) return;

  if (window.currentUser) {
    authBtn.style.display = "none";
    userMenu.style.display = "block";
    document.getElementById("user-email").textContent = window.currentUser.email;
    document.getElementById("user-avatar").textContent =
      (window.currentUser.email || "U")[0].toUpperCase();
    const checkbox = document.getElementById("subscription-checkbox");
    if (checkbox && window.currentProfile) {
      checkbox.checked = window.currentProfile.is_subscribed;
    }
    const langSelect = document.getElementById("email-lang-select");
    if (langSelect && window.currentProfile) {
      langSelect.value = window.currentProfile.language || "en";
    }
  } else {
    authBtn.style.display = "block";
    userMenu.style.display = "none";
  }
  renderNewsletterSection();
}

export function renderNewsletterSection() {
  const container = document.getElementById("newsletter-container");
  if (!container) return;

  if (window.currentUser && window.currentProfile) {
    const subscribed = window.currentProfile.is_subscribed;
    container.innerHTML = `
      <h2 class="newsletter-title">${escapeHtml(t("sections.newsletter"))}</h2>
      <p class="newsletter-desc">${escapeHtml(subscribed ? t("auth.subscribed") : t("auth.notSubscribed"))}</p>
      <div class="newsletter-status">
        <button type="button" class="newsletter-btn" id="newsletter-toggle-btn">
          ${escapeHtml(subscribed ? t("auth.unsubscribeBtn") : t("auth.subscribeBtn"))}
        </button>
      </div>
    `;
    document
      .getElementById("newsletter-toggle-btn")
      ?.addEventListener("click", async () => {
        const btn = document.getElementById("newsletter-toggle-btn");
        btn.disabled = true;
        if (window.toggleSubscription) await window.toggleSubscription(!window.currentProfile.is_subscribed);
        btn.disabled = false;
        updateAuthUI();
      });
  } else {
    container.innerHTML = `
      <h2 class="newsletter-title">${escapeHtml(t("sections.newsletter"))}</h2>
      <p class="newsletter-desc">${escapeHtml(t("sections.newsletterDesc"))}</p>
      <form class="newsletter-form" id="newsletter-form">
        <input type="email" class="newsletter-input" placeholder="${escapeHtml(t("sections.emailPlaceholder"))}" required autocomplete="email" />
        <button type="submit" class="newsletter-btn">${escapeHtml(t("sections.subscribe"))}</button>
      </form>
    `;
    document
      .getElementById("newsletter-form")
      ?.addEventListener("submit", (e) => {
        e.preventDefault();
        openAuthModal("register");
      });
  }
}

export function openAuthModal(mode, { email } = {}) {
  authMode = ["login", "register", "reset", "update"].includes(mode) ? mode : "login";
  const resolvedEmail =
    typeof email === "string"
      ? email.trim()
      : authMode === "update"
        ? (window.currentUser?.email || "").trim()
        : rememberedEmail;
  // In update mode never carry over a previous account's address.
  if (authMode === "update" || resolvedEmail) rememberedEmail = resolvedEmail;
  renderAuthModal();
  const modal = document.getElementById("auth-modal");
  if (modal) modal.style.display = "flex";
  const focusTarget = authMode === "update" ? getEl("auth-password") : getEl("auth-email");
  focusTarget?.focus();
}

export function closeAuthModal() {
  const modal = document.getElementById("auth-modal");
  if (modal) modal.style.display = "none";
}

/** Refresh dynamic modal labels when the site language changes. */
export function refreshAuthModalLabels() {
  const modal = document.getElementById("auth-modal");
  if (modal && modal.style.display !== "none") renderAuthModal({ preserveMessages: true });
}

export function initAuthUI() {
  document.getElementById("auth-btn")?.addEventListener("click", () => {
    openAuthModal("login");
  });

  document.getElementById("auth-modal-close")?.addEventListener("click", closeAuthModal);
  document.getElementById("auth-modal")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeAuthModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAuthModal();
  });

  document.getElementById("auth-switch-link")?.addEventListener("click", () => {
    const next = authMode === "reset" ? "login" : authMode === "login" ? "register" : "login";
    openAuthModal(next);
  });

  document.getElementById("auth-forgot-link")?.addEventListener("click", () => {
    const email = getEl("auth-email")?.value.trim() || "";
    openAuthModal("reset", { email });
  });

  // Failed/expired Supabase recovery links should give users an actionable way to retry.
  window.__onPasswordRecoveryError = (errorCode) => {
    openAuthModal("reset");
    setMessages(t(errorCode === "otp_expired" ? "auth.errorLinkExpired" : "auth.errorLinkInvalid"));
  };

  // Opened automatically when Supabase completes a password-recovery callback.
  window.__onPasswordRecovery = (email) => {
    openAuthModal("update", { email });
    if (email || window.currentUser?.email) return;
    // Bootstrap may still be loading the recovery session; fill as soon as it resolves.
    window.supabaseClient?.auth?.getSession()
      .then(({ data }) => {
        const sessionEmail = data?.session?.user?.email;
        const emailInput = getEl("auth-email");
        if (sessionEmail && authMode === "update" && emailInput) {
          rememberedEmail = sessionEmail.trim();
          emailInput.value = rememberedEmail;
        }
      })
      .catch(() => {});
  };

  document.getElementById("auth-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = getEl("auth-email").value.trim();
    const password = getEl("auth-password").value;
    const confirmPassword = getEl("auth-confirm-password")?.value || "";
    const submitBtn = getEl("auth-submit-btn");
    const restoreSubmitButton = () => {
      const labelKey = {
        login: "auth.loginAction",
        register: "auth.registerAction",
        reset: "auth.resetAction",
        update: "auth.updateAction",
      }[authMode] || "auth.loginAction";
      submitBtn.disabled = false;
      submitBtn.textContent = t(labelKey);
    };

    if (email) rememberedEmail = email;
    setMessages();

    try {
      if (authMode === "reset") {
        if (!email) {
          setMessages(t("auth.errorInvalidEmail"));
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = t("auth.resetSending");
        const { error } = await window.requestPasswordReset(email);
        if (error) {
          // Errors belong in the error element (red), never the success element (green).
          setMessages(resetErrorMessage(error));
        } else {
          // Show the neutral message to avoid disclosing whether the email exists.
          setMessages("", t("auth.resetSent"));
        }
        return;
      }

      if (authMode === "update") {
        if (password.length < 6) {
          setMessages(t("auth.errorPasswordShort"));
          return;
        }
        if (password !== confirmPassword) {
          setMessages(t("auth.errorPasswordMismatch"));
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = t("auth.updating");
        const { error } = await window.updatePassword(password);
        if (error) {
          setMessages(error.message || t("auth.errorInvalid"));
          return;
        }
        await window.signOut?.();
        openAuthModal("login");
        setMessages("", t("auth.passwordUpdated"));
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent =
        authMode === "login" ? t("auth.loggingIn") : t("auth.registering");

      if (authMode === "login") {
        const { error } = await window.signIn(email, password);
        if (error) {
          setMessages(t("auth.errorInvalid"));
        } else {
          closeAuthModal();
        }
      } else {
        const { error } = await window.signUp(email, password);
        if (error) {
          const message = error.message || "";
          setMessages(
            message.includes("already registered")
              ? t("auth.errorExists")
              : message
          );
        } else {
          setMessages("", t("auth.checkEmail"));
        }
      }
    } catch (err) {
      console.warn("Auth request failed:", err);
      setMessages(t("auth.errorRequestFailed"));
    } finally {
      restoreSubmitButton();
    }
  });

  document.getElementById("user-menu-trigger")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("user-dropdown")?.classList.toggle("active");
  });

  document.addEventListener("click", () => {
    document.getElementById("user-dropdown")?.classList.remove("active");
  });

  document.getElementById("subscription-checkbox")?.addEventListener("change", async (e) => {
    if (window.toggleSubscription) await window.toggleSubscription(e.target.checked);
    renderNewsletterSection();
  });

  document.getElementById("email-lang-select")?.addEventListener("change", async (e) => {
    if (window.updateEmailLanguage) await window.updateEmailLanguage(e.target.value);
  });

  document.getElementById("logout-btn")?.addEventListener("click", () => {
    if (window.signOut) window.signOut();
  });
}

window.updateAuthUI = updateAuthUI;
window.openAuthModal = openAuthModal;
