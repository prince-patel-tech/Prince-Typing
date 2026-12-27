# KeyDrift v4.1.0 — Production Merge & Deployment QA Report

**Production URL:** https://prince-typing-project.vercel.app/  
**GitHub Pages Mirror:** https://prince-patel-tech.github.io/Prince-Typing/  
**Repository:** https://github.com/prince-patel-tech/Prince-Typing  
**Safety Backups (Untouched):**
- `backup/pre-upgrade-2026-12-27` (`92c5bf87`) — original pre-v4 backup
- `backup/pre-v4.1-2026-12-27` (`ca4a8372`) — exact v4.0.1 backup before v4.1.0 merge
- Local scratch backups: `kd_v2_backup`, `kd_v3_backup`, `kd_v31_backup`, plus `KeyDrift-v3.2-Production-PWA.zip`

---

## 1. What v4.1.0 Merged (Zero Lost Features, Zero Data Loss)

**Kept 100% from live v4.0.1:**
- `Prince Royale` default + **30 themes** (`css/themes-studio.css`, search/filter/favorites)
- **12 vehicles** (`Mahindra Thar`, `Mahindra Scorpio`, `Toyota Fortuner`, `Maruti Suzuki Swift` + 8 more)
- Independent character & word spacing + font weight
- Fullscreen **Focus Mode**, `js/celebration.js`, balanced progressive XP (`100*(L-1) + 25*(L-1)^2`)
- Legal pages (`privacy.html`, `terms.html`, `community.html`), signup consents, `DOMAIN-SETUP.md`, `004_v4_upgrade.sql`
- Live public Supabase config (`nwkbrpbhkvlkmychrbje.supabase.co`, `sb_publishable_...`, cleaned of duplicate empty block)

**Merged from v3.2.0 / v3.1.0 (Fixes Every Reported Live Bug):**
- **Full-stage native mobile `#hidden-input` overlay** (`inset: 0; width: 100%; height: 100%; font-size: 16px; pointer-events: auto;`), `.focus-overlay` & `.lock-pill` `pointer-events: none`
- **Live Mobile Word Cue** (`#mobile-word-cue`) right above the typing box on phones
- **Exact 3-line mobile viewport fix** (`--typing-size-eff` + `line-height: var(--typing-lh)` directly on `.words-viewport` — fixes clipped 4th line on `390×844`)
- **Android Gboard IME `deleteContentBackward` retreat** + `js/device.js` auto device/orientation/`data-kb-open` adaptation
- **Email validation, typo suggestions** (`gmial.com → gmail.com`), **`isAuthBusy` double-submit lock**, **`60s` persisted resend cooldown**, **`#btn-resend-confirm`**, and plain-language **HTTP `429` Custom SMTP guidance** (full guide in `PLATFORM-LIMITS.md`)
- **Zero forced logout** on Wi-Fi drops / timeouts / 5xx errors (serialized `refreshPromise` mutex)
- **Verified `Sync Now`** (`12s` timeout, retry/backoff, `isSyncing` mutex, `return=representation`, monotonic XP/stat merge, `skipRestart: true` mid-typing guard, **Sync Status** card, offline queue dedupe)
- **Safe schema fallbacks (`42703`/`PGRST204`/`PGRST202`)**: live Supabase currently lacks `is_public` & `consent_version` (`004_v4_upgrade.sql` not run yet), so `saveProfileToCloud()` cleanly falls back and verifies the save immediately instead of returning HTTP `400`!
- **Service Worker (`keydrift-cache-v4.1.0`)**: network-first HTML/JS/CSS, NO `skipWaiting()` in `install`, mid-typing defer guard (`Queued…`), **plus** `hadController` guard fixing the first-visit `clients.claim()` flash-reload!
- **Visible build badge:** `v4.1.0` pill in **About** and `data-kd-version="4.1.0"` on `<html>`.

---

## 2. Automated Verification — **64 / 64 PASSED** (`qa_v41_suite.js`)
- All 39 files present, 16 JS files pass syntax check, 4 CSS files balanced, 100% DOM ID match.
- Single clean `KEYDRIFT_CONFIG` block with zero `service_role`/`sb_secret_` literals.
- `sw.js` `keydrift-cache-v4.1.0`, caches `js/device.js`, `css/themes-studio.css`, legal pages; NO `skipWaiting()` in `install`.
- Default `Prince Royale` + 30 themes + Thar/Scorpio/Fortuner/Swift preserved; words load immediately; full-stage overlay active.
- Live read-only Supabase `leaderboard_public` returned real user (`engr_prince_patel`).
- Mobile `390×844` exact 3 lines + live word cue + `0px` overflow (visually inspected).
- Email typo hint, double-submit lock (`1` call), HTTP `429` SMTP guidance, `60s` cooldown, zero fake session.
- Network-drop session preservation + `42703 is_public` fallback verified.
- Gboard composition + `deleteContentBackward`, SW mid-typing defer, 6 viewports (`390×844`, `844×390`, `768×1024`, `862×768`, `1366×768`, `1920×1080`) all `0px` overflow.
- **0 console errors, 0 page exceptions, 0 failed local requests.**

---

## 3. Remaining External Actions (Supabase Dashboard Only)
1. **Optional additive SQL (`004_v4_upgrade.sql`):** Live Supabase currently lacks `profiles.is_public` & `profiles.consent_version` (`42703`). `v4.1.0` syncs cleanly via safe fallback right now — run `supabase/migrations/004_v4_upgrade.sql` in *Supabase → SQL Editor* anytime to unlock the privacy toggle & consent columns.
2. **Custom SMTP (fixes `"email rate limit exceeded"` permanently):** `mailer_autoconfirm` is `false`, so Supabase's built-in sender caps emails/hour. Configure free Resend/Brevo SMTP in *Supabase → Authentication → Emails → SMTP Settings* (see `PLATFORM-LIMITS.md`).
3. **Real physical phone check:** Verify virtual keyboard behavior and iOS *Add to Home Screen* on real Android/iPhone devices.
