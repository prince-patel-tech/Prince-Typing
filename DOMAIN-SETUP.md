# KeyDrift Custom Domain Configuration Guide

**Current Live GitHub Pages URL:** `https://prince-patel-tech.github.io/Prince-Typing/`  
**Candidate Domains:** `keydrift.in` · `playkeydrift.com` · `keydrift.app`

> **Notice:** Nothing has been purchased and no DNS changes have been applied. Check real-time domain availability & pricing directly with an accredited registrar (e.g., Cloudflare Registrar, Porkbun, Namecheap, or GoDaddy for `.in`) before purchasing.

---

## Step 1 — Check Availability Before Buying
1. Search your preferred domain:
   - `keydrift.in` (recommended for India-focused brand recognition)
   - `playkeydrift.com` (clear game positioning if `keydrift.com` is taken)
   - `keydrift.app` (enforces HTTPS by default via HSTS preload)
2. Check trademark / brand overlap: note that Cisco Talos documented an unrelated cybersecurity malware named *KeyDrift*, so pairing **"KeyDrift Typing"** or `playkeydrift.com` helps distinguish your typing racing platform cleanly in search results.

---

## Step 2 — Configure DNS Records at Your Registrar
Once you purchase a domain (example below uses `playkeydrift.com`), add these DNS records:

### Apex / Root Domain (`playkeydrift.com`) — GitHub Pages `A` Records
| Type | Host / Name | Value | TTL |
|---|---|---|---|
| `A` | `@` | `185.199.108.153` | Auto / 3600 |
| `A` | `@` | `185.199.109.153` | Auto / 3600 |
| `A` | `@` | `185.199.110.153` | Auto / 3600 |
| `A` | `@` | `185.199.111.153` | Auto / 3600 |

### `www` Subdomain (`www.playkeydrift.com`) — `CNAME` Record
| Type | Host / Name | Value | TTL |
|---|---|---|---|
| `CNAME` | `www` | `prince-patel-tech.github.io` | Auto / 3600 |

*(If using only a subdomain such as `keydrift.example.com`, add just the single `CNAME` pointing to `prince-patel-tech.github.io`.)*

---

## Step 3 — Connect Safely to GitHub Pages (Zero Downtime)
1. In GitHub → `prince-patel-tech/Prince-Typing` → **Settings → Pages**.
2. Under **Custom domain**, enter your purchased domain (e.g., `playkeydrift.com`) and click **Save** (GitHub automatically commits a `CNAME` file to `main` — do not delete it).
3. Wait for DNS propagation and the TLS certificate check to turn green (10 min – 24 hrs).
4. Check **Enforce HTTPS**.
5. Do **not** remove or rename the repository while DNS propagates — GitHub automatically redirects `https://prince-patel-tech.github.io/Prince-Typing/` once the custom domain + HTTPS are active.
6. Update **Supabase Dashboard → Authentication → URL Configuration** (`Site URL` and `Redirect URLs`) to include the new HTTPS domain, and update `REDIRECT_URL` inside `config/supabase-config.js`.
7. Verify `https://yourdomain/` loads cleanly, PWA installs cleanly, and Auth / Multiplayer / Leaderboard all work before announcing the switch.
