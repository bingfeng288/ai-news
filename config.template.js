// Reference template for an optional local Supabase override.
// Not loaded by index.html; inject window.__APP_CONFIG__ before app scripts if needed.
// Never commit a real secret — only URL and publishable/anon key belong here.
window.__APP_CONFIG__ = {
  SUPABASE_URL: "YOUR_SUPABASE_URL",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",
};
