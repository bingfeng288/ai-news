/* global supabase, updateAuthUI */
/* exported initAuth, signUp, signIn, requestPasswordReset, updatePassword, signOut, toggleSubscription, updateEmailLanguage, currentUser, currentProfile */
// Supabase Auth Module
const config = { ...(window.__PUBLIC_CONFIG__ || {}), ...(window.__APP_CONFIG__ || {}) };
const SUPABASE_URL = config.SUPABASE_URL;
const SUPABASE_ANON_KEY = config.SUPABASE_ANON_KEY;

const supabaseClient =
  SUPABASE_URL && SUPABASE_ANON_KEY && typeof supabase !== "undefined"
    ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;
if (!supabaseClient) {
  console.error("Supabase unavailable (missing config or CDN). Auth features disabled.");
}
// Share the authenticated client with the social widget (comments / likes / shares).
window.supabaseClient = supabaseClient;

let currentUser = null;
let currentProfile = null;
let passwordRecoveryHandled = false;
let pendingRecoverySession = null;

// Supabase parses the recovery URL during createClient(), which can emit
// PASSWORD_RECOVERY before initAuth() registers its listener. Capture it early.
if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") pendingRecoverySession = session || pendingRecoverySession;
  });
}

// Keep window.* mirrors in sync with the local state. auth-ui.js (a module)
// reads window.currentUser / window.currentProfile, but primitives/objects are
// assigned by value — so every mutation of the local vars must re-assign window.
function syncAuthState() {
  window.currentUser = currentUser;
  window.currentProfile = currentProfile;
}

// Remove one-time recovery tokens from the address bar after Supabase consumes them.
function cleanRecoveryUrl() {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ["code", "type", "error", "error_code", "error_description", "auth"]) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    const hashRaw = url.hash.replace(/^#/, "");
    if (/^(access_token|refresh_token|token_type|expires_in|type|error|error_code|error_description)=/.test(hashRaw)) {
      url.hash = "";
      changed = true;
    }
    if (changed) {
      history.replaceState("", document.title, url.pathname + url.search + url.hash);
    }
  } catch (_e) {
    // Ignore malformed URLs.
  }
}

// Supabase sends failed recovery links back with #error=access_denied&error_code=otp_expired...
function authErrorFromUrl() {
  try {
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const query = url.searchParams;
    const hasError = hash.has("error") || hash.has("error_code") ||
      query.has("error_code") || (query.has("error") && query.has("error_description"));
    if (!hasError) return null;
    return {
      code: hash.get("error_code") || query.get("error_code") || "",
      description: hash.get("error_description") || query.get("error_description") || "",
    };
  } catch (_e) {
    return null;
  }
}

function isRecoveryCallbackUrl() {
  const href = window.location.href;
  const hash = window.location.hash.replace(/^#/, "");
  return /(?:^|[#?&])type=recovery(?:&|$)/.test(href) ||
    /^(access_token|refresh_token)=/.test(hash) ||
    /[?&]code=/.test(window.location.search);
}

// Fallback: read the account email from the one-time recovery link's JWT payload
// when the SDK has not materialized a session yet.
function emailFromRecoveryUrl() {
  try {
    const url = new URL(window.location.href);
    const direct = url.searchParams.get("email");
    if (direct) return direct.trim();
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
    const token = hashParams.get("access_token");
    if (!token) return "";
    let b64 = (token.split(".")[1] || "").replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const payload = JSON.parse(atob(b64));
    return typeof payload.email === "string" ? payload.email.trim() : "";
  } catch (_e) {
    return "";
  }
}

function handlePasswordRecovery(session) {
  if (passwordRecoveryHandled) return;
  passwordRecoveryHandled = true;
  if (session) {
    currentUser = session.user;
    syncAuthState();
  }
  const email = session?.user?.email || currentUser?.email || emailFromRecoveryUrl();
  cleanRecoveryUrl();
  window.__onPasswordRecovery?.(email);
}

async function initAuth() {
  const authError = authErrorFromUrl();
  if (authError) {
    cleanRecoveryUrl();
    window.__onPasswordRecoveryError?.(authError.code);
  }
  if (!supabaseClient) { updateAuthUI(); return; }

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      if (session) {
        currentUser = session.user;
        syncAuthState();
      }
      handlePasswordRecovery(session);
      if (session) loadProfileQuietly();
    } else if (event === "SIGNED_IN" && session) {
      currentUser = session.user;
      syncAuthState();
      loadProfileQuietly();
    } else if (event === "SIGNED_OUT") {
      currentUser = null;
      currentProfile = null;
      syncAuthState();
    }
    updateAuthUI();
    window.__onAuthChanged?.();
  });

  let session = null;
  try {
    const result = await supabaseClient.auth.getSession();
    session = result.data.session;
    if (session) {
      currentUser = session.user;
      syncAuthState();
    }
  } catch (e) {
    console.warn("Supabase auth unavailable:", e.message);
  }
  if (pendingRecoverySession || isRecoveryCallbackUrl()) {
    // Open the recovery form immediately; a slow profiles query must never block it.
    handlePasswordRecovery(pendingRecoverySession || session);
    if (currentUser) loadProfileQuietly();
  } else if (session) {
    loadProfileQuietly();
  }
  updateAuthUI();
  window.__onAuthChanged?.();
}

async function loadProfile() {
  if (!currentUser) return;
  const { data, error } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .single();
  if (!error) currentProfile = data;
  syncAuthState();
}

// supabase-js awaits onAuthStateChange callbacks inside signInWithPassword().
// A slow or failing profiles query must never hold the login promise hostage.
function loadProfileQuietly() {
  void loadProfile().catch((e) => {
    console.warn("Profile load failed:", e?.message || e);
  });
}

async function signUp(email, password) {
  if (!supabaseClient) return { data: null, error: new Error("Auth unavailable") };
  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
  });
  return { data, error };
}

async function signIn(email, password) {
  if (!supabaseClient) return { data: null, error: new Error("Auth unavailable") };
  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email,
    password,
  });
  return { data, error };
}

async function requestPasswordReset(email) {
  if (!supabaseClient) return { data: null, error: new Error("Auth unavailable") };
  const redirectTo = `${window.location.origin}/`;
  const { data, error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo,
  });
  return { data, error };
}

async function updatePassword(password) {
  if (!supabaseClient) return { data: null, error: new Error("Auth unavailable") };
  const { data, error } = await supabaseClient.auth.updateUser({ password });
  if (!error && data?.user) {
    currentUser = data.user;
    syncAuthState();
  }
  return { data, error };
}

async function signOut() {
  if (supabaseClient) await supabaseClient.auth.signOut();
  currentUser = null;
  currentProfile = null;
  syncAuthState();
  updateAuthUI();
  window.__onAuthChanged?.();
}

async function toggleSubscription(subscribe) {
  if (!supabaseClient || !currentUser) return { error: "Not authenticated" };
  const updates = {
    is_subscribed: subscribe,
    subscribed_at: subscribe ? new Date().toISOString() : null,
    language: (typeof window !== "undefined" && window.__currentLang) || localStorage.getItem("lang") || "en",
  };
  const { data, error } = await supabaseClient
    .from("profiles")
    .update(updates)
    .eq("id", currentUser.id)
    .select()
    .single();
  if (!error) currentProfile = data;
  syncAuthState();
  return { data, error };
}

async function updateEmailLanguage(lang) {
  if (!supabaseClient || !currentUser) return { error: "Not authenticated" };
  const { data, error } = await supabaseClient
    .from("profiles")
    .update({ language: lang })
    .eq("id", currentUser.id)
    .select()
    .single();
  if (!error) currentProfile = data;
  syncAuthState();
  return { data, error };
}

// Expose to window for cross-module access from auth-ui.js
window.initAuth = initAuth;
window.signUp = signUp;
window.signIn = signIn;
window.requestPasswordReset = requestPasswordReset;
window.updatePassword = updatePassword;
window.signOut = signOut;
window.toggleSubscription = toggleSubscription;
window.updateEmailLanguage = updateEmailLanguage;
syncAuthState();
