// ===== Microsoft Clarity configuration & snippet builder =====
// Pure helpers: configuration is the single source of truth for all pages.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CLARITY_START = "<!-- ANALYTICS:CLARITY:START -->";
export const CLARITY_END = "<!-- ANALYTICS:CLARITY:END -->";

const DEFAULT_CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../clarity.json");
const ID_PATTERN = /^[a-z0-9]{6,32}$/i;
const PLACEHOLDERS = new Set(["YOUR_CLARITY_ID", "YOUR_PROJECT_ID", "REPLACE_ME", "TODO", "EXAMPLE"]);

/** Only accept a real-looking Clarity project ID; reject placeholders and HTML injection. */
export function normalizeProjectId(raw) {
  const id = String(raw ?? "").trim();
  if (!ID_PATTERN.test(id) || PLACEHOLDERS.has(id.toUpperCase())) return "";
  return id;
}

/**
 * Resolve Clarity config.
 * Priority: CLARITY_PROJECT_ID / CLARITY_ENABLED env > clarity.json.
 * Invalid config never throws — analytics must not break the build.
 */
export function loadClarityConfig({ configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  let file = {};
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, "utf8"));
      if (parsed && typeof parsed === "object") file = parsed;
    } catch {
      file = {};
    }
  }
  const enabled = env.CLARITY_ENABLED !== undefined
    ? !/^(0|false|no|off)$/i.test(String(env.CLARITY_ENABLED).trim())
    : file.enabled !== false;
  const consentMode = file.consentMode === "on-consent" ? "on-consent" : "auto";
  return {
    projectId: enabled ? normalizeProjectId(env.CLARITY_PROJECT_ID || file.projectId) : "",
    enabled,
    consentMode,
  };
}

/** Official Clarity async loader; empty string when not configured. */
export function renderClarityScript(config = {}) {
  const id = normalizeProjectId(config.projectId);
  if (!id) return "";
  const loader = `!function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);}(window,document,"clarity","script","${id}");`;
  if (config.consentMode === "on-consent") {
    return `<script>\nwindow.__clarityConsent=function(){if(window.__clarityLoaded)return;window.__clarityLoaded=true;${loader}window.clarity("consent");};\nwindow.addEventListener("ai-news:consent",window.__clarityConsent,{once:true});\n</script>`;
  }
  return `<script>${loader}</script>`;
}
