# KeyDrift v4.2.0 — ₹0 Free-Tier Scaling, Custom SMTP, Turnstile & Quota Guide

> **Transparency note:** Live remaining usage meters inside your private Supabase, Vercel, Brevo/Resend, and Cloudflare dashboards cannot be read from the frontend or without your dashboard tokens. All numbers below are **published free-tier limits** verified against official docs (2026). KeyDrift never promises "unlimited users", "unlimited emails", or "unlimited database capacity".

---

## 1. Platform & Quota Matrix (₹0 Free Tier)

| Layer / Service | Published Free-Tier Limit | KeyDrift v4.2.0 Optimization | Honest Bottleneck |
|---|---|---|---|
| **Supabase Auth — Default Built-in SMTP** | **~2 emails/hour** (and Supabase restricts default SMTP to org team addresses for non-production testing!) | Double-submit lock, typo suggestions (`gamil.com → gmail.com`), 60s resend cooldown, honest `429` UX | **#1 signup blocker.** Must connect Custom SMTP (Brevo or Resend) for public users! |
| **Supabase Auth — MAU** | **50,000 Monthly Active Users** | Serialized `refreshPromise` mutex prevents duplicate token refresh races | Never turn off email confirmation to bypass email limits — fix SMTP instead. |
| **Supabase PostgreSQL DB** | **500 MB** storage; auto-pauses after ~7 days of zero activity | `races` rows are ~250 B each (~1M rows ≈ ~250 MB). `v4.2` wraps all 12 RLS policies in `(select auth.uid())`, adds `idx_profiles_leaderboard_sort`, and projects explicit leaderboard columns | Upgrade to Pro only if you outgrow 500 MB or need zero auto-pause. |
| **Supabase Egress** | **5 GB cached + 5 GB uncached / month** | `saveProfileToCloud()` returns only `id,updated_at` (~60 B instead of ~4–8 KB, **~98% reduction**), `1500ms` debounce + `keepalive` tab-hide flush, 10s leaderboard cache + pagination (`50`/page) | Heavy unthrottled polling or giant images would drain egress — v4.2 eliminates both. |
| **Supabase Realtime** | **200 concurrent WS connections; 2M messages / month** | **0 WS connections for solo typers** (lazy connect only on `Race` view / `?room=`), clean `leave()` on Leaderboard & ephemeral invite channels, adaptive room poll (`15s` healthy WS / `4s` reconnecting), `3s` debounce on leaderboard `postgres_changes` | At 200+ simultaneous **multiplayer** racers (or 200+ open `Board` tabs), upgrade Supabase Realtime plan. |
| **Vercel Hobby Hosting** | **100 GB bandwidth / month**; static global edge CDN | Pure vanilla HTML/CSS/JS (~300 KB total) cached by Service Worker (`keydrift-cache-v4.2.0`) | Note: Vercel Hobby is intended for personal/non-commercial projects. |
| **GitHub Pages Mirror** | **100 GB/month soft bandwidth limit**, 1 GB repo | Auto-mirrors `prince-patel-tech/Prince-Typing@main` | **Retire old duplicate URL** `princepatel-patelji.github.io/Prince-Typing-Project/` (it ran older code causing typo/429 traffic). |
| **Browser `localStorage` & SW** | ~5 MB `localStorage` / origin | Recent history capped at 100 local runs (cloud DB keeps full history); safe SW updates never reload mid-typing | Clearing browser data clears local guest progress (signed-in users recover from cloud). |

---

## 2. Realistic Concurrent User Capacity (Free Tier — Honest Estimates)

| Simultaneous Users | Solo Typing (No `Race`/`Board` Open) | Active `Board` / Private `Race` | Required Setup |
|---|---|---|---|
| **5–10 users** | **Very smooth** (0 WS, cached static edge, ~10 KB/min DB) | **Very smooth** (≤20 WS, negligible egress) | Connect **Brevo/Resend Custom SMTP** so all 5–10 friends receive confirmation emails! |
| **20–50 users** | **Smooth** (0 WS, RLS InitPlan fixed, `1500ms` debounced saves, ~60 B upsert acks) | **Smooth** (≤100 WS, adaptive `15s` fallback poll, reused lane SVGs) | Custom SMTP **required** + **Cloudflare Turnstile** strongly recommended. |
| **100–500+ users** | **Mostly smooth** on static typing + occasional DB saves (watch **5 GB uncached egress** & **500 MB DB**) | **Bottleneck at 200 concurrent Realtime connections** (`Board` + `Race` combined) | Add Cloudflare CDN caching if needed; move Realtime/DB to Supabase Pro (`$25/mo`) only when you actually hit >180 concurrent live rooms/boards or >4 GB egress/mo. |

---

## 3. Best ₹0 Free Custom SMTP Setup (Fix `"email rate limit exceeded"`)

Per Supabase docs, **both Custom SMTP and Send Email Hook work on the Supabase Free Plan** — and setting Custom SMTP in the Dashboard raises Supabase's Auth email rate limit from the default 2/hr to **30/hr** (you can raise it further under *Authentication → Rate Limits*).

### Best Immediate Free Option (No Custom Domain Required): **Brevo (300 emails/day free)**
1. Sign up free at `https://www.brevo.com`.
2. Go to **Senders, Domains & Dedicated IPs → Senders** and verify your email address.
3. Go to **SMTP & API → SMTP** and generate an **SMTP Key** (password). Note your **SMTP Login** (usually your Brevo account email).
4. In **Supabase Dashboard (`nwkbrpbhkvlkmychrbje`) → Authentication → Emails → SMTP Settings**, enable **Custom SMTP**:
   - **Host:** `smtp-relay.brevo.com`
   - **Port:** `587`
   - **Username:** *(your Brevo SMTP Login)*
   - **Password:** *(your Brevo SMTP Key — ONLY in Supabase Dashboard, NEVER in frontend JS or GitHub!)*
   - **Sender email:** *(your verified sender email)*
   - **Sender name:** `KeyDrift`
5. Click **Save** and test **one** real signup + confirmation email. (Keep **Confirm email = ON** for security!)

### Best Alternative (If You Own a Domain): **Resend (100 emails/day, 3,000/month free)**
1. Sign up free at `https://resend.com` and verify your domain (`SPF`/`DKIM`/`DMARC`).
2. Create an API key (`re_...`).
3. In **Supabase → Authentication → Emails → SMTP Settings**:
   - **Host:** `smtp.resend.com`
   - **Port:** `465`
   - **Username:** `resend`
   - **Password:** *(your `re_...` API key — NEVER in frontend code!)*
   - **Sender email:** `noreply@yourdomain.com`
   - **Sender name:** `KeyDrift`

### Advanced Option (Custom Queues / Multi-Provider): **Supabase Send Email Auth Hook**
- Works on Free Plan if you later need custom HTML templates, queuing, or failover between Brevo + Resend via an Edge Function.

---

## 4. Optional Free Bot Protection: Cloudflare Turnstile (Zero Cost, Ready in v4.2.0)

KeyDrift **v4.2.0** ships built-in, **dormant** Turnstile support (`config/supabase-config.js` → `TURNSTILE_SITE_KEY: ''`). When empty, zero external scripts load and auth works normally. When you're ready to block spam signups:
1. Create a free account at `https://dash.cloudflare.com` → **Turnstile → Add widget**.
2. Add hostnames: `prince-typing-project.vercel.app`, `prince-patel-tech.github.io` (and `localhost` if testing locally).
3. Copy both the **Sitekey** (public) and **Secret Key** (private).
4. In **Supabase Dashboard → Authentication → Bot and Abuse Protection → Enable CAPTCHA protection**, choose **Turnstile**, paste ONLY the **Secret Key**, and Save.
5. In `config/supabase-config.js`, set `TURNSTILE_SITE_KEY: '<your-public-sitekey>'`, redeploy, and test login/signup/reset.
   - **Warning:** Enable Turnstile in Supabase Dashboard and deploy `TURNSTILE_SITE_KEY` together — turning it on in Supabase without the frontend sitekey will reject auth calls!

---

## 5. Additional Dashboard Security Checklist (Manual Steps)
- [ ] **Leaked Password Protection:** Supabase Dashboard → *Authentication → Password Security* → check whether HaveIBeenPwned protection is available on your plan and enable it if offered.
- [ ] **Auth Rate Limits:** After enabling Custom SMTP, verify *Authentication → Rate Limits* allows your expected signup rate (default jumps to 30 emails/hr from Dashboard).
- [ ] **Redirect URLs:** Keep `https://prince-typing-project.vercel.app` and `https://prince-patel-tech.github.io/Prince-Typing` inside *Authentication → URL Configuration*.
- [ ] **Stop Sharing Old Repo URL:** Redirect/archive or warn users away from `https://princepatel-patelji.github.io/Prince-Typing-Project/` (it serves an outdated build without typo hints or cooldowns).
- [ ] **Optional Duplicate Index Cleanup:** `public.rooms` has both `rooms_code_key` (UNIQUE) and `idx_rooms_code` (redundant btree). Safe to leave now (tiny table) or drop `idx_rooms_code` manually in Supabase SQL Editor when you wish.
- [ ] **Security Rules:** NEVER put SMTP passwords, Resend API keys, Turnstile Secret Keys, or Supabase `service_role` keys inside `config/supabase-config.js`, GitHub, or any frontend file.
