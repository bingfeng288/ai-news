// ===== Google Tag Manager configuration & snippet builder =====
// Pure helpers: configuration is the single source of truth for all pages.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const GTM_START = "<!-- ANALYTICS:GTM:START -->";
export const GTM_END = "<!-- ANALYTICS:GTM:END -->";

const DEFAULT_CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../gtm.json");
const ID_PATTERN = /^GTM-[A-Z0-9]{4,20}$/;
const PLACEHOLDERS = new Set(["GTM-XXXXXXX", "GTM-XXXXXXXX", "YOUR_GTM_ID", "REPLACE_ME", "TODO", "EXAMPLE"]);

/** Only accept a real-looking GTM container ID; reject placeholders and HTML injection. */
export function normalizeContainerId(raw) {
  const id = String(raw ?? "").trim().toUpperCase();
  if (!ID_PATTERN.test(id) || PLACEHOLDERS.has(id)) return "";
  return id;
}

/**
 * Resolve GTM config.
 * Priority: GTM_CONTAINER_ID / GTM_ENABLED env > gtm.json.
 * Invalid config never throws — analytics must not break the build.
 */
export function loadGtmConfig({ configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  let file = {};
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, "utf8"));
      if (parsed && typeof parsed === "object") file = parsed;
    } catch {
      file = {};
    }
  }
  const enabled = env.GTM_ENABLED !== undefined
    ? !/^(0|false|no|off)$/i.test(String(env.GTM_ENABLED).trim())
    : file.enabled !== false;
  const consentMode = file.consentMode === "on-consent" ? "on-consent" : "auto";
  return {
    containerId: enabled ? normalizeContainerId(env.GTM_CONTAINER_ID || file.containerId) : "",
    enabled,
    consentMode,
  };
}

/** GTM loader snippet; empty string when not configured. */
export function renderGtmScript(config = {}) {
  const id = normalizeContainerId(config.containerId);
  if (!id) return "";
  const src = `https://www.googletagmanager.com/gtm.js?id=${id}`;
  if (config.consentMode === "on-consent") {
    return `<script>
window.__gtmConsent=function(){if(window.__gtmLoaded)return;window.__gtmLoaded=true;window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};window.gtag('js',new Date());var s=document.createElement('script');s.async=true;s.src='${src}';document.head.appendChild(s);};
window.addEventListener('ai-news:consent',window.__gtmConsent,{once:true});
</script>`;
  }
  return `<script async src="${src}"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
</script>`;
}
