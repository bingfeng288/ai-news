/* global supabase, updateAuthUI */
/* exported initAuth, signUp, signIn, signOut, toggleSubscription, updateEmailLanguage, currentUser, currentProfile */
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

// Keep window.* mirrors in sync with the local state. auth-ui.js (a module)
// reads window.currentUser / window.currentProfile, but primitives/objects are
// assigned by value — so every mutation of the local vars must re-assign window.
function syncAuthState() {
  window.currentUser = currentUser;
  window.currentProfile = currentProfile;
}

async function initAuth() {
  if (!supabaseClient) { updateAuthUI(); return; }
  try {
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    if (session) {
      currentUser = session.user;
      await loadProfile();
    }
  } catch (e) {
    console.warn("Supabase auth unavailable:", e.message);
  }
  updateAuthUI();
  window.__onAuthChanged?.();

  supabaseClient.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_IN" && session) {
      currentUser = session.user;
      await loadProfile();
    } else if (event === "SIGNED_OUT") {
      currentUser = null;
      currentProfile = null;
      syncAuthState();
    }
    updateAuthUI();
    window.__onAuthChanged?.();
  });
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
window.signOut = signOut;
window.toggleSubscription = toggleSubscription;
window.updateEmailLanguage = updateEmailLanguage;
syncAuthState();
