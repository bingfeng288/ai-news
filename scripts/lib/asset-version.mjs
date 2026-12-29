// ===== Content-based version stamp for local JS assets =====
// Vercel/CDN caches /js/*.js for 4 hours without content-hashed filenames.
// Without a shared version stamp, a browser can mix JS files from different
// deployments (e.g. a new auth-ui.js with an old i18n.js), causing raw i18n
// keys to leak into the UI. Any change under js/ invalidates ALL local script
// URLs together, keeping the bundle atomic.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

function collectJsFiles(dir, root, out) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) collectJsFiles(full, root, out);
    else if (name.endsWith(".js")) out.push({ full, key: relative(root, full).split("\\").join("/") });
  }
}

/** Stable 8-hex digest of all local JS files. */
export function computeAssetVersion(root) {
  const files = [];
  collectJsFiles(join(root, "js"), root, files);
  files.sort((a, b) => a.key.localeCompare(b.key));
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file.key);
    hash.update("\0");
    hash.update(readFileSync(file.full));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 8);
}

/** Append the version query without duplicating or disturbing existing params. */
export function versionAssetUrl(url, version) {
  if (!version) return url;
  const [base, query = ""] = String(url).split("?");
  const rest = query.split("&").filter((part) => part && !part.startsWith("v=")).join("&");
  return rest ? `${base}?${rest}&v=${version}` : `${base}?v=${version}`;
}
