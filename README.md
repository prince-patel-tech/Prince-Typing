# KeyDrift v4.0.0 — Type Faster. Drift Harder.

**Created by Prince Patel**

KeyDrift is a distraction-free, installable Progressive Web App (PWA) combining precision typing ergonomics, a customizable **12-vehicle racing garage** (**Mahindra Thar**, **Mahindra Scorpio**, **Toyota Fortuner**, **Maruti Suzuki Swift**, Sports, Drift, Supercars & Special), **30 distinct themes** with **Prince Royale** default and live hover/tap preview, a full **Font Studio** with **independent Character Spacing (`letter-spacing`) and Word Spacing (`word-spacing`)**, **balanced progressive XP leveling**, **Fullscreen Focus Mode**, **acoustic mechanical keyboard switch audio** (or complete silence), Indian Exam Mode, Weak Keys recovery, a real **Supabase-backed Global Leaderboard** with `is_public` privacy toggle, and **Private Friend Multiplayer Rooms** with room codes and Supabase Realtime presence.

---

## What's New in v4.0.0

1. **Independent Character & Word Spacing (`js/settings.js`, `css/themes-studio.css`, `index.html`)**
   - Separate controls for **Character Spacing (`letter-spacing`)** and **Word Spacing (`word-spacing` / `column-gap`)** with `Compact`, `Normal`, `Relaxed`, and `Custom` presets, numeric readout, sliders, live preview, section reset, and persistence.
   - Single-origin caret tracking keeps caret alignment exact across spacing changes and line wraps.

2. **Complete Reset to Default (`Prince Royale`)**
   - Prominent **Reset All to Default** button restores `prince-royale`, fonts, character & word spacing, line height, sound, difficulty, duration, caret, visual effects, and racing settings immediately and syncs to your account.
   - Section-level reset buttons added for Typography, Spacing, Sound, and Typing & Racing.

3. **30 Distinct Professional Themes + Studio Controls (`css/style.css`, `css/themes-studio.css`, `js/data.js`)**
   - Default theme: **Prince Royale**, plus 29 distinct light/dark studio themes (Royal Ivory, Crown Noir, Black Tie, Editorial Ink, Paper Studio, Swiss Grid, Monochrome Studio, Carbon Fiber, Mechanical Workshop, Vintage Terminal, Amber Terminal, Forest Workshop, Copper Forge, Silver Slate, Racing Paddock, Midnight Track, Drift Garage, Retro Arcade, Ocean Mist, Nord Frost, Solarized Light, Solarized Dark, Dracula, Gruvbox, Tokyo Night, Sakura Soft, Desert Dusk, Arctic Glass, Clay Workshop).
   - Search box, Light / Dark / Favorites / Recent filters, star bookmarking, desktop hover preview + revert, and mobile tap preview + Apply bar.

4. **Typography Upgrade & Balanced Progressive XP (`js/settings.js`, `js/statistics.js`)**
   - Added **Font Weight** (`400 / 500 / 600 / 700`) alongside separate UI & Typing fonts (10 Google Fonts), font size, line height, character spacing, and word spacing.
   - Replaced flat `250 XP/level` progression with progressive quadratic curve: `XPThreshold(level) = 100 * (level - 1) + 25 * (level - 1)^2`.
   - Added anti-spam minimum race gates (`>= 30 chars` and `>= 10s`), difficulty multipliers, PB bonus, milestone badges, and 8-second DB rate limiting (`004_v4_upgrade.sql`).

5. **Celebrations, Fullscreen Focus Mode & Expanded Garage (`js/celebration.js`, `js/vehicles.js`)**
   - Subtle confetti & vehicle spotlight celebration triggered ONLY on real multiplayer wins, PB records, level-ups, vehicle unlocks, or achievement badges (capped at 48 CSS particles, respects reduced motion).
   - Explicit **Focus Mode** toggle (CSS fallback for iOS + Fullscreen API on supported browsers + `Esc` exit).
   - Added **Mahindra Scorpio** (starter unlocked) and **Toyota Fortuner** (unlock at 2 races) — **12 total vehicles**.

6. **Sync Hardening, Legal Readiness & Domain Guide**
   - Timestamp-aware cloud sync (`settingsUpdatedAt`) prevents stale cloud data from overwriting newer local edits, displays last sync time & real error states.
   - Added Signup Confirm Password, separate unchecked consent checkboxes, under-18 parental-consent notice (no DOB collected), `is_public` leaderboard privacy toggle, and standalone `privacy.html`, `terms.html`, `community.html`.
   - Added `DOMAIN-SETUP.md` (custom domain checklist for `keydrift.in`, `playkeydrift.com`, `keydrift.app`).
   - Preserves all v3.0.0 capabilities (single-origin caret fix, fast-typing space batching, mechanical PCM audio, Indian Exam Mode, Weak Keys, real Supabase auth/leaderboard/multiplayer).

---

## Project Structure

```text
KeyDrift-Production/
├── index.html                 # Main app shell (keep directly at root!)
├── manifest.json              # Standalone PWA manifest
├── sw.js                      # Offline Service Worker (keydrift-cache-v3.0.0)
├── offline.html               # Offline fallback page
├── package.json               # Metadata & local serve script
├── .env.example               # Environment reference (NO secrets)
├── README.md                  # This guide
├── DATABASE-SETUP.md          # Supabase Auth, RLS, Realtime & Multiplayer setup
├── TEST-REPORT.md             # Honest automated & manual QA results
├── config/
│   └── supabase-config.js     # Paste your PUBLIC Supabase URL & anon key here
├── supabase/
│   └── schema.sql             # Complete PostgreSQL schema, RLS, triggers & RPCs
├── css/
│   ├── style.css              # 10 Prince themes + core stage styles
│   ├── components.css         # Garage, Leaderboard, Multiplayer, Font Studio, Modals
│   └── responsive.css         # Mobile/tablet/desktop breakpoints + reduced motion
├── js/
│   ├── data.js                # Themes, fonts, EN 200/1000, Hinglish, exams, daily
│   ├── vehicles.js            # Thar, Swift + 8 cars, SVGs & 3D Canvas Showroom
│   ├── storage.js             # LocalStorage v3 + v1/v2 auto-migration
│   ├── supabase-client.js     # Auth, PostgREST, atomic RPCs & Realtime WS client
│   ├── sound.js               # Mechanical PCM audio engine | Sound OFF
│   ├── settings.js            # Theme preview + Font Studio + audio applier
│   ├── statistics.js          # Formulas, XP, achievements, chart & heatmap
│   ├── race-engine.js         # Solo Drift Track & multi-lane multiplayer lanes
│   ├── typing-engine.js       # Root-cause fixed typing engine
│   ├── leaderboard.js         # Live Supabase leaderboard + Champion #1
│   ├── multiplayer.js         # Private rooms, invites, presence & winner sync
│   └── app.js                 # Application controller & event wiring
└── assets/
    ├── favicon.svg
    ├── icon-192.png
    ├── icon-512.png
    └── apple-touch-icon.png
```

---

## Local Setup (Step by Step)

1. Extract the ZIP archive into a folder.
2. Open the extracted folder in **VS Code**.
3. Run via **VS Code Live Server** (right-click `index.html` → *Open with Live Server*) or run `npx serve .` in a terminal.
4. Open `http://127.0.0.1:5500` (or the printed localhost address).
   - *Note:* Opening `index.html` directly via `file://` disables Service Workers and PWA installation. Always use `http://localhost` or `https://`.
5. *(Optional for Cloud Auth, Leaderboard & Multiplayer)* Follow **`DATABASE-SETUP.md`** to configure Supabase. Solo typing, Garage, Font Studio, Themes, Weak Keys, Exam Mode, Daily Challenge, and Local Backup all work 100% offline immediately!

---

## Deployment (Vercel / Netlify / GitHub Pages)

- **No build step required.** Upload/push the folder containing `index.html` at the root.
- **Vercel:** Import repo → Framework Preset: `Other` → Build Command: *(empty)* → Output Directory: `.` → Deploy.
- **Netlify:** Drag & drop the folder or link repo → Build Command: *(empty)* → Publish Directory: `.`.
- **GitHub Pages:** Settings → Pages → Deploy from branch `main`, folder `/ (root)`.

---

## Install as App (PWA)

- **Windows (Chrome / Edge):** Click **Install** in the header or address bar.
- **Android (Chrome):** Menu (`⋮`) → **Install app** / **Add to Home screen**.
- **iPhone (Safari):** Share icon → **Add to Home Screen**.

---

## Troubleshooting

- **Old version showing after update:** Click **Reload** on the bottom update banner, or clear site storage in DevTools → Application → Service Workers → Unregister.
- **Leaderboard / Multiplayer shows setup notice:** Add your public `SUPABASE_URL` and `SUPABASE_ANON_KEY` into `config/supabase-config.js` and run `supabase/schema.sql`.
- **Mobile keyboard not opening:** Tap directly inside the typing stage box.
- **Google Fonts offline:** When offline, fonts fall back cleanly to system UI/monospace fonts with zero broken UI.

---

## Asset & License Notes

- **Fonts:** Loaded via Google Fonts (`Inter`, `Roboto`, `Poppins`, `Manrope`, `Space Grotesk`, `Outfit`, `JetBrains Mono`, `Fira Code`, `IBM Plex Mono`, `Space Mono` — all SIL Open Font License 1.1).
- **Audio:** Original procedural acoustic PCM buffers synthesized inside `js/sound.js` (zero third-party MP3/WAV licensing issues).
- **Vehicles:** Original vector SVG silhouettes and procedural 3D Canvas geometry in `js/vehicles.js` (zero copied proprietary 3D meshes). Note: vehicle names **Mahindra Thar** and **Maruti Suzuki Swift** are referenced as recognizable enthusiast car models in gameplay.
