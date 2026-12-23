// ===== Baidu site verification configuration & meta builder =====
// Pure helpers: configuration is the single source of truth for all pages.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const BAIDU_START = "<!-- SEO:BAIDU:START -->";
export const BAIDU_END = "<!-- SEO:BAIDU:END -->";

const DEFAULT_CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../baidu.json");
const CONTENT_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const PLACEHOLDERS = new Set(["YOUR_CODE", "REPLACE_ME", "TODO", "EXAMPLE", "CODEVA-XXXXXXXXXX"]);

/** Only accept a real-looking Baidu site verification code (no HTML/attribute injection). */
export function normalizeVerification(raw) {
  const code = String(raw ?? "").trim();
  if (!CONTENT_PATTERN.test(code) || PLACEHOLDERS.has(code.toUpperCase())) return "";
  return code;
}

/**
 * Resolve Baidu verification config.
 * Priority: BAIDU_SITE_VERIFICATION / BAIDU_VERIFICATION_ENABLED env > baidu.json.
 * Invalid config never throws — SEO verification must not break the build.
 */
export function loadBaiduConfig({ configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  let file = {};
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, "utf8"));
      if (parsed && typeof parsed === "object") file = parsed;
    } catch {
      file = {};
    }
  }
  const enabled = env.BAIDU_VERIFICATION_ENABLED !== undefined
    ? !/^(0|false|no|off)$/i.test(String(env.BAIDU_VERIFICATION_ENABLED).trim())
    : file.enabled !== false;
  return {
    content: enabled ? normalizeVerification(env.BAIDU_SITE_VERIFICATION || file.content) : "",
    enabled,
  };
}

/** Official Baidu HTML tag verification meta; empty string when not configured. */
export function renderBaiduMeta(config = {}) {
  const code = normalizeVerification(config.content);
  if (!code) return "";
  return `<meta name="baidu-site-verification" content="${code}" />`;
}
