/* ══════════════════════════════════════════════════════════════
   KeyDrift — config/supabase-config.js
   PUBLIC Supabase Project URL and Publishable (anon) Key.
   SECURITY WARNING: NEVER place your `service_role` key here.
   Row Level Security (RLS) in supabase/schema.sql protects all data.
   ══════════════════════════════════════════════════════════════ */
window.KEYDRIFT_CONFIG = {
  SUPABASE_URL: 'https://nwkbrpbhkvlkmychrbje.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_v6FS0mbhYUgW95kme3jCjw_vE2g10Ep',
  REDIRECT_URL: 'https://prince-typing-project.vercel.app',
  // Optional free Cloudflare Turnstile Site Key (public key ONLY — never put Secret Key here).
  // Leave '' until Turnstile is created in Cloudflare AND enabled in Supabase Auth → Bot Protection.
  TURNSTILE_SITE_KEY: ''
};
