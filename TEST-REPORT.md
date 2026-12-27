# KeyDrift v4.0.1 — Honest Automated & Live Browser QA Report

**Live URL:** https://prince-patel-tech.github.io/Prince-Typing/  
**GitHub Repository:** https://github.com/prince-patel-tech/Prince-Typing  
**Backup Branch (Original v3.0.0):** `backup/pre-upgrade-2026-12-27` (`92c5bf87ae6c2a4fd2ddf4e65d2a18b2b982b3d8`)  
**v4.0.0 Feature Commit:** `44bb452660c2e9cab983b45ae8713f9ad451a5e2`  
**v4.0.1 Hotfix Commit:** `b92b45da38044ff77b60f14dbc1cb8067d8fde50`  
**Date:** 2026-12-27

---

## 1. Automated Static & Unit Checks (Node.js) — PASSED (38/38)

- `node --check` passed on all **15 JS files** (`13` in `js/`, `config/supabase-config.js`, `sw.js`).
- `manifest.json` valid JSON (`#C89B3C` / `#18171C`).
- `sw.js` cache bumped to `keydrift-cache-v4.0.1`; all **29** `CORE_ASSETS` exist on disk.
- `KD.Data.THEMES` contains **30 unique themes**; index `0` is `prince-royale`; every theme has a matching `[data-theme="..."]` CSS rule.
- Balanced CSS braces across `css/style.css`, `css/themes-studio.css`, `css/components.css`, `css/responsive.css`.
- Single-origin caret invariant intact (`.word { position: static; }`), CSS variables `--typing-ws` & `--typing-weight` wired.
- `KD.Vehicles.VEHICLES` contains **12 vehicles** including `mahindra-thar`, `mahindra-scorpio`, `toyota-fortuner`, `maruti-swift`.
- Settings defaults validated (`theme=prince-royale`, `letterSpacing=0.01`, `wordSpacing=0.45`, `fontWeight=400`).
- Progressive XP formula verified exact match with `100*(L-1) + 25*(L-1)^2` (`L1:0, L2:125, L3:300, L5:800, L10:2925, L15:6300, L20:10925, L30:23925`).
- Anti-spam XP gate verified (`<30 chars` or `<10s` → `0 XP`; `30s@60wpm` → `50 XP`; `30s@85wpm hard PB` → `118 XP`; capped at `180 XP`).
- All **272** `$('#id')` selectors in `js/app.js` exist in `index.html`.
- Local links/assets resolve across `index.html`, `privacy.html`, `terms.html`, `community.html`, `offline.html`.
- Zero `service_role` keys, `sb_secret_*`, or hardcoded JWTs found in repo files.
- `supabase/schema.sql` and `supabase/migrations/004_v4_upgrade.sql` synced (`is_public`, `consent_version`, `consent_at`, `prince-royale`, `mahindra-scorpio`, `trg_races_rate_limit`, `diff_mult`).

---

## 2. Live Browser QA (Deployed GitHub Pages) — PASSED

### Round 1 (`44bb4526`, `?v=4`)
- **Initial HTTP/Network:** 19/19 requests returned HTTP 200; `data-theme="prince-royale"`.
- **Theme Studio:** 30 theme cards rendered; search `"Dracula"` → 1; `Dark` filter → 17; hover preview + Cancel reverted cleanly to `prince-royale`.
- **Independent Character & Word Spacing + Caret Accuracy:**
  - `Relaxed` char (`0.05em`) + `Compact` word (`0.28em`): `--typing-ls: 0.05em; --typing-ws: 0.28em;`; caret `dx`: `0.00px` (word 0 start), `0.20px` (word 0 mid), `0.12px` (word 1 start), `0.25px` (word 6 mid), `0.07px` (word 7 start).
  - `Compact` char (`-0.01em`) + `Relaxed` word (`0.78em`): `--typing-ls: -0.01em; --typing-ws: 0.78em;`; caret `dx`: `0.00px` (word 0 start), `0.35px` (word 0 mid), `0.03px` (word 1 start), `0.33px` (word 1 mid), `0.35px` (word 6 start), `0.40px` (word 6 mid).
  - Fast typing + Backspace (`"plan"` delete 2 chars & retype): `4/4` correct spans, zero skips or duplicates.
- **Vehicle Garage:** 12 `.v-card` items present incl. Mahindra Thar, Mahindra Scorpio, Toyota Fortuner, Maruti Suzuki Swift. Equipping `Mahindra Scorpio` updated `#race-vehicle-name` live on the Drift Track.
- **Focus Mode:** `#btn-focus-mode` enabled `body.is-fullscreen-focus` + visible `#focus-exit-bar`; `Escape` exited cleanly.
- **Stats & XP:** `Level 1 · 51 / 125 XP (51 total)`, `74 XP to Level 2`, `Next milestone: Lv 3 — Intermediate Racer Tier`, active theme `Prince Royale`.
- **Signup Consents:** `#signup-password-confirm` visible; `#consent-terms`, `#consent-leaderboard`, `#consent-age` all unchecked by default.
- **Legal Pages:** `privacy.html`, `terms.html`, `community.html` all returned HTTP 200.
- **Responsive Overflow:** `hScrollDelta = 0` at `1280x800`, `768x1024`, `390x844`, and `844x390` (note: on `390px` narrow mobile, `<nav>` and mode toolbar intentionally scroll horizontally inside their containers rather than overflowing the document).

### Bugs Caught in Round 1 & Fixed in v4.0.1 (`b92b45da`)
1. **Recursion bug (`js/app.js:83`):** `markSettingsChanged()` recursively called itself instead of `scheduleCloudSave()`, throwing `RangeError: Maximum call stack size exceeded` and blocking `localStorage` persistence on `Reset All to Default` and `Favorites` updates. **Fixed.**
2. **Word spacing slider snapping (`index.html`):** `#set-word-spacing` had `step="0.02"` (`min="0.18"`), snapping `0.45` to `0.46`. Changed to `step="0.01"`. **Fixed.**
3. **Header wrap at ~862px (`css/responsive.css`):** Raised nav-wrap breakpoint from `860px` to `960px` so the `Theme` button fits cleanly. **Fixed.**
4. **SW cache version (`sw.js`):** Bumped to `keydrift-cache-v4.0.1`. **Fixed.**

### Round 2 Re-Verification (`b92b45da`, `?v=401`) — ALL PASSED
- **Console / Page / Network Errors:** `0` across theme switching, favorites, spacing edits, garage equip, reset all, and reloads.
- **Favorites Live Update:** Favoriting `Dracula` showed `1` card in `★ Favorites`; unfavoriting inside `★ Favorites` dropped to `0` immediately without switching tabs.
- **Persistence & Reset All:** Set `Dracula` + `0.05em` char + `0.28em` word → reloaded → all 3 persisted. Clicked `Reset All to Default` → `#set-word-spacing` read exact `"0.45"` (`step="0.01"`), `data-theme="prince-royale"`, `--typing-ls: 0.01em`, `--typing-ws: 0.45em` → reloaded → all defaults persisted.
- **Header at `862x842`:** Nav wrapped cleanly onto row 2; `Theme` button right edge `831.2px <= 862px` with zero clipping.

---

## 3. Not Tested Automatically (Manual Steps Required)

These items could **not** be executed automatically because they require your Supabase SQL Editor access, two live user accounts, physical devices, speakers, or legal review:

- [ ] **Run `supabase/migrations/004_v4_upgrade.sql` in Supabase Dashboard → SQL Editor** (enables `is_public`, `consent_version`/`consent_at`, `prince-royale` DB default, balanced DB XP trigger, and 8-second anti-spam cooldown trigger).
- [ ] **Supabase Auth Redirect URLs:** Add `https://prince-patel-tech.github.io/Prince-Typing/` (and any future custom domain) in Supabase Dashboard → Authentication → URL Configuration. Note `config/supabase-config.js` still lists `REDIRECT_URL: 'https://prince-typing-project.vercel.app'` (kept untouched per project rules).
- [ ] **Live 2-account end-to-end tests:** Signup email verification, login, password reset email delivery, cross-device sync, RLS isolation check, private multiplayer room race, atomic winner sync, and account deletion.
- [ ] **Physical device checks:** Real Android soft keyboard input/focus/scroll, iPhone Safari *Add to Home Screen* install flow, OS native fullscreen prompts, and mechanical keyboard audio ear-test.
- [ ] **Custom domain setup:** Availability checks, purchase (requires your permission), DNS, and GitHub Pages HTTPS (`DOMAIN-SETUP.md`).
- [ ] **Legal review:** Have a qualified lawyer review `privacy.html`, `terms.html`, and `community.html` against India DPDP Act 2023 / DPDP Rules 2025 commencement dates and your actual operating model.
