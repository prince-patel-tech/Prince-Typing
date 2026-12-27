# KeyDrift v3.2.0 — Platform, Provider & Quota Limits

> **Transparency note:** Live remaining quota counters inside your private Supabase and Vercel dashboards cannot be queried from this environment without dashboard login credentials / management API tokens. Below are the documented **published free-tier limits** for every service KeyDrift uses, exact bottlenecks, and free fixes (no paid upgrades purchased or required unless you outgrow them).

---

## 1. Platform & Quota Matrix

| Service / Layer | Free-Tier Limit (Published Baseline) | Impact on KeyDrift | Exact Fix / Upgrade Path |
|---|---|---|---|
| **Supabase Auth — Built-in Email Sender** | Very low shared hourly quota (~2–4 emails/hour on default built-in SMTP, intended for testing only) | **EXACT cause of `"email rate limit exceeded"`** when sharing KeyDrift with multiple friends for signup confirmation or password reset | Connect **Custom SMTP** in Supabase Dashboard → *Authentication → Emails → SMTP Settings* (see Section 2 below). Never bypass rate limits or create fake accounts. |
| **Supabase Auth — MAU & Rate Limits** | 50,000 Monthly Active Users (Free Tier) | Supports large friend groups and early community launches comfortably | Pro plan increases quotas when needed. |
| **Supabase PostgreSQL Database** | 500 MB storage; unlimited API requests under fair-use; auto-pauses after ~7 days of zero activity | Stores `profiles`, `races`, `rooms`, `room_participants`, `room_invitations` (thousands of races take only a few MB) | Periodically open/use the app or upgrade to Pro to disable 7-day pause. |
| **Supabase Egress** | 5 GB / month cached + 5 GB / month uncached (Free Tier; check your dashboard for current exact meter) | Compact JSON payloads keep usage tiny | Monitor *Settings → Billing / Usage* in Supabase. |
| **Supabase Realtime** | 200 concurrent connections; 2M messages / month (Free Tier) | Live private multiplayer rooms, presence & winner sync | `js/multiplayer.js` throttles progress broadcasts so rooms stay lightweight. |
| **Vercel Hobby Hosting** | 100 GB bandwidth / month; static edge CDN; zero build minutes needed for vanilla HTML/CSS/JS | Fast global static delivery of KeyDrift | Keep assets compressed & clean; avoid mixed-version uploads! |
| **Browser `localStorage`** | ~5 MB per origin | Stores `keydrift_state_v3`, `keydrift_pre_upgrade_backup`, `keydrift_supabase_session`, and cooldown timestamp | History is capped at 100 recent sessions locally (`races` table holds full cloud history). |
| **PWA Cache Storage (SW)** | Browser-managed dynamic quota (typically tens to hundreds of MB depending on free disk) | Caches 32 small app assets (`~200–300 KB` total) under `keydrift-cache-v3.2.0` | Network-first for HTML/JS/CSS prevents stale version locks; old caches auto-purge on activate. |

---

## 2. How to Fix `"email rate limit exceeded"` Permanently (Free)

KeyDrift **v3.2.0** already adds client-side protections:
- Email format validation + common typo suggestions (e.g. `gmial.com → gmail.com`).
- Double-submit lock (`isAuthBusy`) so impatient taps never fire duplicate signups.
- `60s` `localStorage`-persisted cooldown on **Resend Confirmation** and rate-limited requests.
- Clear plain-language error messaging on HTTP `429` / `over_email_send_rate_limit`.

However, Supabase's built-in sender still caps total emails/hour server-side. To remove that bottleneck cleanly:

### Recommended Option A: Resend (Free Tier — 100 emails/day, 3,000/month)
1. Create a free account at `https://resend.com` and verify your domain (or test with sandbox restrictions).
2. Create an API key (starts with `re_...`).
3. Open **Supabase Dashboard → Authentication → Emails → SMTP Settings**.
4. Enable **Custom SMTP** and enter:
   - **Host:** `smtp.resend.com`
   - **Port:** `465`
   - **Username:** `resend`
   - **Password:** *(your Resend API key — paste ONLY in Supabase Dashboard, NEVER in frontend JS!)*
   - **Sender email:** e.g. `noreply@yourdomain.com`
   - **Sender name:** `KeyDrift`
5. Save and test a real signup + confirmation email.

### Option B: Brevo (Free Tier — 300 emails/day)
1. Create a free account at `https://brevo.com` and verify your sender email.
2. Go to *SMTP & API* to get your SMTP login & SMTP key.
3. Configure in **Supabase Dashboard → Authentication → Emails → SMTP Settings** (`smtp-relay.brevo.com`, port `587`).

### Option C: Gmail SMTP App Password (Only for very small private groups)
- Requires 2-Step Verification + Google App Password; strict anti-spam/daily limits and slower deliverability. Prefer Resend or Brevo for real users.

### Alternative Auth Setting Check (Only if you understand the trade-off)
- Inside **Supabase → Authentication → Providers → Email**, `Confirm email` controls whether new users must click a verification link before logging in. Keeping `Confirm email` **ON** protects against fake/typo emails and abuse — only disable it temporarily during private testing, never on an open public site without spam protection.

---

## 3. Security Rules for External Credentials
- **NEVER** put Resend API keys, SMTP passwords, or Supabase `service_role` keys inside `config/supabase-config.js`, GitHub, or any frontend file.
- Only `SUPABASE_URL` and the public `SUPABASE_ANON_KEY` belong in `config/supabase-config.js`.
- Check your live remaining quotas anytime at:
  - Supabase Dashboard → *Project Settings → Usage*
  - Vercel Dashboard → *Account / Project → Usage*
