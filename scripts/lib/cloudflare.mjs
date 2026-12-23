// ===== Cloudflare Web Analytics configuration & snippet builder =====
// Pure helpers: configuration is the single source of truth for all pages.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CLOUDFLARE_START = "<!-- ANALYTICS:CLOUDFLARE:START -->";
export const CLOUDFLARE_END = "<!-- ANALYTICS:CLOUDFLARE:END -->";

const DEFAULT_CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../cloudflare.json");
const TOKEN_PATTERN = /^[a-f0-9]{32}$/i;
const PLACEHOLDERS = new Set(["00000000000000000000000000000000", "YOUR_TOKEN", "REPLACE_ME", "TODO", "EXAMPLE"]);

/** Only accept a real-looking 32-hex Cloudflare Web Analytics token. */
export function normalizeToken(raw) {
  const token = String(raw ?? "").trim();
  if (!TOKEN_PATTERN.test(token) || PLACEHOLDERS.has(token.toLowerCase())) return "";
  return token;
}

/**
 * Resolve Cloudflare Web Analytics config.
 * Priority: CF_ANALYTICS_TOKEN / CF_ANALYTICS_ENABLED env > cloudflare.json.
 * Invalid config never throws — analytics must not break the build.
 */
export function loadCloudflareConfig({ configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  let file = {};
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, "utf8"));
      if (parsed && typeof parsed === "object") file = parsed;
    } catch {
      file = {};
    }
  }
  const enabled = env.CF_ANALYTICS_ENABLED !== undefined
    ? !/^(0|false|no|off)$/i.test(String(env.CF_ANALYTICS_ENABLED).trim())
    : file.enabled !== false;
  return {
    token: enabled ? normalizeToken(env.CF_ANALYTICS_TOKEN || file.token) : "",
    enabled,
  };
}

/** Official Cloudflare Web Analytics beacon snippet; empty string when not configured. */
export function renderCloudflareScript(config = {}) {
  const token = normalizeToken(config.token);
  if (!token) return "";
  return `<!-- Cloudflare Web Analytics -->
<script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${token}"}'></script>
<!-- End Cloudflare Web Analytics -->`;
}
