/* ══════════════════════════════════════════════════════════════
   KeyDrift v4.2.0 — js/supabase-client.js
   Production-Hardened Supabase GoTrue Auth + PostgREST + Atomic RPCs +
   Native Phoenix Channels WebSocket Realtime Client.
   - Never logs users out on network drops, timeouts, or 5xx errors!
   - 12s AbortController timeout + exponential backoff retry.
   - Serialized refreshPromise mutex (safe rotating refresh tokens).
   - Email validation, typo suggestions, 429 SMTP guidance & resend.
   - Compact verified writes (select=id,updated_at) + keepalive flush.
   - Optional dormant Cloudflare Turnstile CAPTCHA token support.
   - Paginated explicit-column leaderboard queries.
   ══════════════════════════════════════════════════════════════ */
window.KeyDrift = window.KeyDrift || {};

(function (KD) {
  'use strict';

  const SESSION_KEY = 'keydrift_supabase_session';
  const cfg = () => window.KEYDRIFT_CONFIG || {};
  const REQUEST_TIMEOUT_MS = 12000;

  function getUrl() {
    return String(cfg().SUPABASE_URL || '').trim().replace(/\/+$/, '');
  }
  function getKey() {
    return String(cfg().SUPABASE_ANON_KEY || '').trim();
  }
  function getTurnstileSiteKey() {
    return String(cfg().TURNSTILE_SITE_KEY || '').trim();
  }
  function withCaptcha(bodyObj, captchaToken) {
    const tok = String(captchaToken || '').trim();
    if (tok) bodyObj.gotrue_meta_security = { captcha_token: tok };
    return bodyObj;
  }

  function isConfigured() {
    const u = getUrl();
    const k = getKey();
    if (!u || !k) return false;
    if (!/^https:\/\/[a-z0-9.-]+/i.test(u)) return false;
    // Security guard: block service_role JWTs accidentally placed in client config
    try {
      const parts = k.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload && payload.role === 'service_role') {
          console.error('SECURITY BLOCK: Never use Supabase service_role key in frontend code!');
          return false;
        }
      }
    } catch (e) {}
    return true;
  }

  let session = null;
  try {
    const saved = window.localStorage.getItem(SESSION_KEY);
    if (saved) session = JSON.parse(saved);
  } catch (e) { session = null; }

  function saveSession(s) {
    session = s || null;
    try {
      if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else window.localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function isRetryableError(err) {
    if (!err) return false;
    if (err.isTimeout || err.isNetwork) return true;
    return [429, 500, 502, 503, 504].includes(Number(err.status));
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  async function api(path, options = {}, useAuthToken = true, retryCount = 1) {
    if (!isConfigured()) {
      const e = new Error('Supabase is not configured yet. Add your public URL and anon key to config/supabase-config.js.');
      e.code = 'NOT_CONFIGURED';
      throw e;
    }
    const headers = Object.assign({
      'apikey': getKey(),
      'Content-Type': 'application/json'
    }, options.headers || {});

    if (useAuthToken && session && session.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
    } else if (!headers['Authorization']) {
      headers['Authorization'] = `Bearer ${getKey()}`;
    }

    const timeoutMs = options.timeoutMs || REQUEST_TIMEOUT_MS;
    let lastErr = null;

    for (let attempt = 0; attempt <= retryCount; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(`${getUrl()}${path}`, Object.assign({}, options, { headers, signal: ctrl.signal }));
        clearTimeout(timer);
        let data = null;
        const text = await res.text();
        if (text) {
          try { data = JSON.parse(text); } catch (e) { data = text; }
        }
        if (!res.ok) {
          const msg = (data && (data.msg || data.message || data.error_description || data.error || data.details)) || `Request failed (${res.status})`;
          const err = new Error(String(msg));
          err.status = res.status;
          err.pgCode = (data && data.code) || '';
          err.data = data;
          if (attempt < retryCount && isRetryableError(err)) {
            await sleep(450 * Math.pow(2, attempt));
            lastErr = err;
            continue;
          }
          throw err;
        }
        return data;
      } catch (e) {
        clearTimeout(timer);
        if (e.name === 'AbortError') {
          const te = new Error('Request timed out. Check your internet speed and try again.');
          te.isTimeout = true;
          lastErr = te;
        } else if (e.status !== undefined) {
          throw e;
        } else {
          const ne = new Error(navigator.onLine === false ? 'You appear to be offline.' : 'Network error reaching Supabase server.');
          ne.isNetwork = true;
          lastErr = ne;
        }
        if (attempt < retryCount && isRetryableError(lastErr)) {
          await sleep(450 * Math.pow(2, attempt));
          continue;
        }
        throw lastErr;
      }
    }
    throw lastErr || new Error('Unexpected request failure.');
  }

  // Serializes refresh attempts so parallel calls never race on rotating refresh tokens!
  let refreshPromise = null;
  async function refreshSessionIfNeeded() {
    if (!isConfigured() || !session || !session.refresh_token) return null;
    const expiresAt = Number(session.expires_at) || 0;
    const nowSec = Math.floor(Date.now() / 1000);
    if (expiresAt > nowSec + 60) return session;

    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      try {
        const refreshed = await api('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: session.refresh_token })
        }, false, 1);
        if (refreshed && refreshed.access_token) {
          refreshed.expires_at = Math.floor(Date.now() / 1000) + (refreshed.expires_in || 3600);
          if (!refreshed.user && session && session.user) refreshed.user = session.user;
          saveSession(refreshed);
          return refreshed;
        }
        return session;
      } catch (e) {
        // ONLY clear session if Supabase EXPLICITLY rejected the refresh token (401/400 revoked)!
        const msg = String(e.message || '').toLowerCase();
        const explicitlyRevoked =
          e.status === 401 ||
          (e.status === 400 && (msg.includes('invalid') || msg.includes('expired') || msg.includes('revoked') || msg.includes('already used')));
        if (explicitlyRevoked) {
          saveSession(null);
          return null;
        }
        return session;
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }

  async function restoreSession() {
    if (!isConfigured() || !session) return null;
    const valid = await refreshSessionIfNeeded();
    if (!valid) return null;
    try {
      const user = await api('/auth/v1/user', { method: 'GET' }, true, 1);
      if (user && user.id) {
        session.user = user;
        saveSession(session);
        return user;
      }
    } catch (e) {
      if (e.status === 401) {
        saveSession(null);
        return null;
      }
      return session.user || null;
    }
    return session.user || null;
  }

  /* ── Auth & Email Validation Helpers ── */
  const EMAIL_DOMAIN_TYPOS = {
    'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmaill.com': 'gmail.com', 'gnail.com': 'gmail.com',
    'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'yahho.com': 'yahoo.com', 'yhoo.com': 'yahoo.com',
    'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'outllok.com': 'outlook.com',
    'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
    'iclod.com': 'icloud.com', 'icloud.con': 'icloud.com'
  };

  function validateEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return { ok: false, email: clean, error: 'Please enter your email address.', suggestion: '' };
    if (/\s/.test(clean) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      return { ok: false, email: clean, error: 'Enter a valid email format (e.g. name@gmail.com).', suggestion: '' };
    }
    const [local, domain] = clean.split('@');
    const fixedDomain = EMAIL_DOMAIN_TYPOS[domain] || '';
    const suggestion = fixedDomain ? `${local}@${fixedDomain}` : '';
    return { ok: true, email: clean, error: '', suggestion };
  }

  function formatAuthError(err) {
    if (!err) return 'Authentication error. Please try again.';
    const raw = String(err.message || err || '');
    const low = raw.toLowerCase();
    if (err.status === 429 || low.includes('rate limit') || low.includes('over_email_send_rate_limit') || low.includes('too many requests')) {
      return 'Email rate limit reached on Supabase default sender (few emails/hour across all users). Wait 15–60 minutes before retrying, or connect Custom SMTP (Resend/Brevo) in Supabase Dashboard → Authentication → Emails → SMTP Settings.';
    }
    if (low.includes('email not confirmed')) {
      return 'Your email is not confirmed yet. Check your inbox/spam folder, or click "Resend Confirmation" below.';
    }
    if (low.includes('invalid login credentials')) {
      return 'Incorrect email or password. Double-check both fields or use Reset Password.';
    }
    if (low.includes('user already registered') || low.includes('already exists')) {
      return 'An account with this email already exists. Switch to Log In instead.';
    }
    if (low.includes('signups not allowed')) {
      return 'New registrations are currently disabled in Supabase Auth settings.';
    }
    return raw;
  }

  async function resendConfirmationEmail(email, captchaToken = '') {
    const v = validateEmail(email);
    if (!v.ok) throw new Error(v.error);
    const redirect = cfg().REDIRECT_URL || (window.location.origin + window.location.pathname);
    await api('/auth/v1/resend', {
      method: 'POST',
      body: JSON.stringify(withCaptcha({ type: 'signup', email: v.email, options: { emailRedirectTo: redirect } }, captchaToken))
    }, false, 0);
    return true;
  }

  /* ── Auth ── */
  async function checkUsernameAvailable(username) {
    if (!isConfigured()) return true;
    const clean = String(username || '').trim().toLowerCase();
    if (clean.length < 3) return false;
    const res = await api('/rest/v1/rpc/check_username_available', {
      method: 'POST',
      body: JSON.stringify({ candidate: clean })
    }, false);
    return res === true;
  }

  async function signUp({ displayName, username, email, password, captchaToken = '' }) {
    const cleanUser = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUser)) {
      throw new Error('Username must be 3–20 characters (letters, numbers, underscore only).');
    }
    const ev = validateEmail(email);
    if (!ev.ok) throw new Error(ev.error);
    if (!password || password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }
    const available = await checkUsernameAvailable(cleanUser);
    if (!available) throw new Error('That username is already taken. Try another one.');

    const data = await api('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify(withCaptcha({
        email: ev.email,
        password,
        data: {
          display_name: (displayName || cleanUser).trim().slice(0, 24),
          username: cleanUser,
          consent_version: 'v4-2026-12',
          consent_at: new Date().toISOString()
        }
      }, captchaToken))
    }, false, 0);

    if (data && data.access_token) {
      data.expires_at = Math.floor(Date.now() / 1000) + (data.expires_in || 3600);
      saveSession(data);
    }
    return {
      user: data && (data.user || data),
      needsEmailConfirm: !(data && data.access_token)
    };
  }

  async function signIn({ email, password, captchaToken = '' }) {
    if (!email || !password) throw new Error('Enter both your email and password.');
    const data = await api('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify(withCaptcha({ email: email.trim(), password }, captchaToken))
    }, false, 0);
    if (!data || !data.access_token) throw new Error('Login failed. Verify your credentials.');
    data.expires_at = Math.floor(Date.now() / 1000) + (data.expires_in || 3600);
    saveSession(data);
    return data.user;
  }

  async function signOut() {
    if (isConfigured() && session && session.access_token) {
      try { await api('/auth/v1/logout', { method: 'POST' }, true, 0); } catch (e) {}
    }
    realtime.disconnect();
    saveSession(null);
  }

  async function sendPasswordReset(email, captchaToken = '') {
    const ev = validateEmail(email);
    if (!ev.ok) throw new Error(ev.error);
    const redirect = cfg().REDIRECT_URL || (window.location.origin + window.location.pathname);
    await api(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirect)}`, {
      method: 'POST',
      body: JSON.stringify(withCaptcha({ email: ev.email }, captchaToken))
    }, false, 0);
    return true;
  }

  async function deleteOwnAccount() {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) throw new Error('Sign in before deleting your account.');
    await api('/rest/v1/rpc/delete_own_account', { method: 'POST', body: '{}' }, true);
    realtime.disconnect();
    saveSession(null);
    return true;
  }

  /* ── Profile & Race Persistence ── */
  async function fetchOwnProfile() {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) {
      const e = new Error('Session expired. Please sign in again.');
      e.status = 401;
      throw e;
    }
    const rows = await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(valid.user.id)}&select=*`, { method: 'GET' }, true, 1);
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  }

  async function saveProfileToCloud(state, opts = {}) {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) {
      const e = new Error('Session expired. Sign in to sync profile.');
      e.status = 401;
      throw e;
    }
    const s = state.settings || {};
    const basePayload = {
      id: valid.user.id,
      username: state.profile.username,
      display_name: state.profile.displayName,
      avatar: state.profile.avatar,
      country: state.profile.country || '',
      show_country: !!state.profile.showCountry,
      selected_vehicle: state.garage.selectedVehicle,
      vehicle_custom: state.garage.vehicleCustom || {},
      unlocked_vehicles: state.garage.unlockedVehicles || KD.Storage.STARTER_VEHICLES,
      theme: s.theme,
      settings: s,
      goals: state.goals,
      weak_keys: state.weakKeys,
      achievements: state.achievements || [],
      social_links: state.profile.socialLinks,
      streak: state.stats.streak || 0,
      last_active_date: state.stats.lastActiveDate || ''
    };
    const v3Payload = Object.assign({}, basePayload, {
      font_prefs: {
        uiFont: s.uiFont,
        typingFont: s.typingFont,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        letterSpacing: s.letterSpacing,
        wordSpacing: s.wordSpacing
      }
    });
    const v4Payload = Object.assign({}, v3Payload, {
      is_public: state.profile.isPublic !== false,
      consent_version: state.profile.consentVersion || '',
      consent_at: state.profile.consentAt || null
    });

    const keepalive = !!opts.keepalive;
    const upsert = (body) => api('/rest/v1/profiles?on_conflict=id&select=id,updated_at', {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(body),
      keepalive
    }, true, keepalive ? 0 : 1);

    let rows;
    let schemaNote = '';
    try {
      rows = await upsert(v4Payload);
    } catch (err) {
      const m = String((err && err.message) || '');
      const missingV4 = err && (err.pgCode === 'PGRST204' || err.pgCode === '42703' || /is_public|consent_version|consent_at/i.test(m));
      if (!missingV4) throw err;
      try {
        rows = await upsert(v3Payload);
        schemaNote = 'Synced cleanly (run 004_v4_upgrade.sql for privacy/consent columns)';
      } catch (err2) {
        const m2 = String((err2 && err2.message) || '');
        const missingFont = err2 && (err2.pgCode === 'PGRST204' || err2.pgCode === '42703' || /font_prefs/i.test(m2));
        if (!missingFont) throw err2;
        rows = await upsert(basePayload);
        schemaNote = 'Synced cleanly (run schema.sql + 004_v4_upgrade.sql for extra columns)';
      }
    }
    const savedRow = Array.isArray(rows) && rows.length ? rows[0] : null;
    if (!savedRow) throw new Error('Server did not confirm saved profile row.');
    return { ok: true, row: savedRow, schemaNote };
  }

  // Server-validated & deduplicated race submission (safe fallback ONLY if RPC absent)
  async function submitRaceResult(racePayload) {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) {
      const e = new Error('Session expired. Sign in to sync races.');
      e.status = 401;
      throw e;
    }
    const rpcBody = {
      p_client_race_id: racePayload.clientRaceId || null,
      p_mode: String(racePayload.mode || 'time'),
      p_label: String(racePayload.label || '').slice(0, 64),
      p_difficulty: String(racePayload.difficulty || 'medium'),
      p_category: String(racePayload.category || 'common'),
      p_lang: String(racePayload.lang || 'en200'),
      p_duration_sec: Math.max(1, Math.round(racePayload.elapsedSec || 1)),
      p_net_wpm: Math.max(0, Math.min(350, Math.round(racePayload.netWpm || 0))),
      p_raw_wpm: Math.max(0, Math.min(400, Math.round(racePayload.rawWpm || 0))),
      p_accuracy: Math.max(0, Math.min(100, Number(racePayload.accuracy || 0))),
      p_consistency: Math.max(0, Math.min(100, Math.round(racePayload.consistency || 0))),
      p_errors: Math.max(0, Math.round(racePayload.errors || 0)),
      p_correct_chars: Math.max(0, Math.round(racePayload.correct || 0)),
      p_total_chars: Math.max(0, Math.round(racePayload.totalTyped || 0)),
      p_vehicle_id: String(racePayload.vehicleId || 'mahindra-thar'),
      p_punct: !!racePayload.punct,
      p_nums: !!racePayload.nums,
      p_exam_passed: typeof racePayload.examPassed === 'boolean' ? racePayload.examPassed : null,
      p_is_daily: !!racePayload.isDaily,
      p_room_id: racePayload.roomId || null
    };
    try {
      const res = await api('/rest/v1/rpc/submit_race_result', {
        method: 'POST',
        body: JSON.stringify(rpcBody)
      }, true, 1);
      return res || { ok: true };
    } catch (err) {
      const missingRpc = err && (err.status === 404 || err.pgCode === 'PGRST202' || /submit_race_result/i.test(String(err.message || '')));
      if (!missingRpc) throw err;
      await api('/rest/v1/races', {
        method: 'POST',
        headers: { 'Prefer': 'return=representation' },
        body: JSON.stringify({
          user_id: valid.user.id,
          mode: rpcBody.p_mode,
          label: rpcBody.p_label,
          difficulty: rpcBody.p_difficulty,
          category: rpcBody.p_category,
          lang: rpcBody.p_lang,
          duration_sec: rpcBody.p_duration_sec,
          net_wpm: rpcBody.p_net_wpm,
          raw_wpm: rpcBody.p_raw_wpm,
          accuracy: rpcBody.p_accuracy,
          consistency: rpcBody.p_consistency,
          errors: rpcBody.p_errors,
          correct_chars: rpcBody.p_correct_chars,
          total_chars: rpcBody.p_total_chars,
          vehicle_id: rpcBody.p_vehicle_id,
          punct: rpcBody.p_punct,
          nums: rpcBody.p_nums,
          exam_passed: rpcBody.p_exam_passed,
          is_daily: rpcBody.p_is_daily
        })
      }, true, 1);
      return { ok: true, legacyInsert: true };
    }
  }

  async function recordRace(racePayload) {
    return submitRaceResult(racePayload);
  }

  async function fetchOwnRaces(limit = 40) {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) return [];
    const rows = await api(`/rest/v1/races?user_id=eq.${encodeURIComponent(valid.user.id)}&order=created_at.desc&limit=${limit}`, { method: 'GET' }, true);
    return Array.isArray(rows) ? rows : [];
  }

  const LB_PUBLIC_COLS = 'id,username,display_name,avatar,country,selected_vehicle,vehicle_livery,best_wpm,avg_wpm,best_accuracy,total_races,wins,xp,achievements,public_socials';

  async function fetchLeaderboard(period = 'all', limit = 50, offset = 0) {
    if (!isConfigured()) return { configured: false, rows: [], hasMore: false };
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const safeOffset = Math.max(0, Math.min(10000, Math.floor(Number(offset) || 0)));
    if (period === 'all') {
      const rows = await api(
        `/rest/v1/leaderboard_public?select=${LB_PUBLIC_COLS}&order=best_wpm.desc,best_accuracy.desc,wins.desc&limit=${safeLimit}&offset=${safeOffset}`,
        { method: 'GET' },
        false
      );
      const list = Array.isArray(rows) ? rows : [];
      return { configured: true, rows: list, hasMore: list.length === safeLimit };
    }
    const maxRows = Math.min(100, safeOffset + safeLimit);
    const rows = await api('/rest/v1/rpc/get_leaderboard', {
      method: 'POST',
      body: JSON.stringify({ period, max_rows: maxRows })
    }, false);
    const all = Array.isArray(rows) ? rows : [];
    const page = all.slice(safeOffset, safeOffset + safeLimit);
    return { configured: true, rows: page, hasMore: maxRows < 100 && all.length >= maxRows };
  }

  /* ── Private Multiplayer Room Database Helpers ── */
  async function createRoom({ durationSec, difficulty, passageText, vehicleId, vehicleLivery }) {
    await refreshSessionIfNeeded();
    return api('/rest/v1/rpc/create_private_room', {
      method: 'POST',
      body: JSON.stringify({
        p_duration_sec: durationSec,
        p_difficulty: difficulty,
        p_passage_text: passageText,
        p_vehicle_id: vehicleId,
        p_vehicle_livery: vehicleLivery || {}
      })
    }, true);
  }

  async function joinRoomByCode({ code, vehicleId, vehicleLivery }) {
    await refreshSessionIfNeeded();
    return api('/rest/v1/rpc/join_room_by_code', {
      method: 'POST',
      body: JSON.stringify({
        p_code: code,
        p_vehicle_id: vehicleId,
        p_vehicle_livery: vehicleLivery || {}
      })
    }, true);
  }

  async function fetchRoomState(roomId) {
    await refreshSessionIfNeeded();
    const [rooms, participants] = await Promise.all([
      api(`/rest/v1/rooms?id=eq.${encodeURIComponent(roomId)}&select=*`, { method: 'GET' }, true),
      api(`/rest/v1/room_participants?room_id=eq.${encodeURIComponent(roomId)}&order=finished_at.asc.nullslast,net_wpm.desc`, { method: 'GET' }, true)
    ]);
    return {
      room: Array.isArray(rooms) && rooms.length ? rooms[0] : null,
      participants: Array.isArray(participants) ? participants : []
    };
  }

  async function updateParticipantState(roomId, patch) {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) return false;
    await api(`/rest/v1/room_participants?room_id=eq.${encodeURIComponent(roomId)}&user_id=eq.${encodeURIComponent(valid.user.id)}`, {
      method: 'PATCH',
      headers: { 'Prefer': 'return=minimal' },
      body: JSON.stringify(patch)
    }, true);
    return true;
  }

  async function leaveRoom(roomId) {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) return;
    await api(`/rest/v1/room_participants?room_id=eq.${encodeURIComponent(roomId)}&user_id=eq.${encodeURIComponent(valid.user.id)}`, {
      method: 'DELETE'
    }, true);
  }

  async function cancelRoom(roomId) {
    await refreshSessionIfNeeded();
    await api(`/rest/v1/rooms?id=eq.${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      headers: { 'Prefer': 'return=minimal' },
      body: JSON.stringify({ status: 'cancelled' })
    }, true);
  }

  async function startRoomCountdown(roomId) {
    await refreshSessionIfNeeded();
    return api('/rest/v1/rpc/start_room_countdown', {
      method: 'POST',
      body: JSON.stringify({ p_room_id: roomId })
    }, true);
  }

  async function markRoomRacing(roomId) {
    await refreshSessionIfNeeded();
    await api(`/rest/v1/rooms?id=eq.${encodeURIComponent(roomId)}&status=eq.countdown`, {
      method: 'PATCH',
      headers: { 'Prefer': 'return=minimal' },
      body: JSON.stringify({ status: 'racing' })
    }, true);
  }

  async function finishMultiplayerRace(roomId) {
    await refreshSessionIfNeeded();
    return api('/rest/v1/rpc/finish_multiplayer_race', {
      method: 'POST',
      body: JSON.stringify({ p_room_id: roomId })
    }, true);
  }

  async function findPublicPlayerByUsername(username) {
    await refreshSessionIfNeeded();
    const rows = await api('/rest/v1/rpc/find_public_player_by_username', {
      method: 'POST',
      body: JSON.stringify({ p_username: String(username || '').trim().toLowerCase() })
    }, true);
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  }

  async function sendInvitation({ roomId, roomCode, fromProfile, toUserId }) {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) throw new Error('Sign in to invite friends.');
    await api('/rest/v1/room_invitations', {
      method: 'POST',
      headers: { 'Prefer': 'return=representation' },
      body: JSON.stringify({
        room_id: roomId,
        room_code: roomCode,
        from_user_id: valid.user.id,
        from_username: fromProfile.username,
        from_display_name: fromProfile.displayName,
        to_user_id: toUserId,
        status: 'pending'
      })
    }, true);
    return true;
  }

  async function fetchMyInvitations() {
    const valid = await refreshSessionIfNeeded();
    if (!valid || !valid.user) return [];
    const uid = encodeURIComponent(valid.user.id);
    const rows = await api(`/rest/v1/room_invitations?or=(to_user_id.eq.${uid},from_user_id.eq.${uid})&order=created_at.desc&limit=20`, { method: 'GET' }, true);
    return Array.isArray(rows) ? rows : [];
  }

  async function respondInvitation(inviteId, status) {
    await refreshSessionIfNeeded();
    await api(`/rest/v1/room_invitations?id=eq.${encodeURIComponent(inviteId)}`, {
      method: 'PATCH',
      headers: { 'Prefer': 'return=minimal' },
      body: JSON.stringify({ status })
    }, true);
    return true;
  }

  /* ── Native Supabase Realtime Client (Phoenix Channels WS v1) ── */
  const realtime = (function createRealtime() {
    let ws = null;
    let hbTimer = null;
    let refCounter = 1;
    let reconnectAttempt = 0;
    let reconnectTimer = null;
    let manuallyClosed = false;
    const channels = new Map(); // topic -> { handlers: {}, presenceState: {}, trackPayload: null }
    let statusCb = null;

    function nextRef() { return String(refCounter++); }

    function wsUrl() {
      const httpUrl = getUrl();
      const wsBase = httpUrl.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
      return `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(getKey())}&vsn=1.0.0`;
    }

    function sendRaw(msg) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
        return true;
      }
      return false;
    }

    function setConnStatus(s) {
      if (statusCb) statusCb(s);
    }

    function mergePresenceDiff(stateObj, diff) {
      const next = Object.assign({}, stateObj);
      if (diff.leaves) {
        Object.keys(diff.leaves).forEach((k) => { delete next[k]; });
      }
      if (diff.joins) {
        Object.keys(diff.joins).forEach((k) => { next[k] = diff.joins[k]; });
      }
      return next;
    }

    function joinTopicOnSocket(topic, entry) {
      const accessToken = (session && session.access_token) || getKey();
      const configObj = {
        broadcast: { self: false, ack: false },
        presence: { key: (session && session.user && session.user.id) || '' }
      };
      if (entry.pgFilter) {
        configObj.postgres_changes = [entry.pgFilter];
      }
      sendRaw({
        topic: `realtime:${topic}`,
        event: 'phx_join',
        payload: { config: configObj, access_token: accessToken },
        ref: nextRef()
      });
      if (entry.trackPayload) {
        setTimeout(() => {
          sendRaw({
            topic: `realtime:${topic}`,
            event: 'presence',
            payload: { type: 'track', payload: entry.trackPayload },
            ref: nextRef()
          });
        }, 250);
      }
    }

    function connect() {
      if (!isConfigured()) return false;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return true;
      manuallyClosed = false;
      setConnStatus('connecting');
      try {
        ws = new WebSocket(wsUrl());
      } catch (e) {
        setConnStatus('offline');
        return false;
      }

      ws.onopen = () => {
        reconnectAttempt = 0;
        setConnStatus('online');
        clearInterval(hbTimer);
        hbTimer = setInterval(() => {
          sendRaw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRef() });
        }, 25000);
        channels.forEach((entry, topic) => joinTopicOnSocket(topic, entry));
      };

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (!msg || !msg.topic) return;
        const topic = msg.topic.replace(/^realtime:/, '');
        const entry = channels.get(topic);
        if (!entry) return;

        if (msg.event === 'broadcast' && msg.payload) {
          const evName = msg.payload.event;
          const fnList = entry.handlers[`broadcast:${evName}`] || [];
          fnList.forEach((fn) => fn(msg.payload.payload));
        } else if (msg.event === 'presence_state') {
          entry.presenceState = msg.payload || {};
          (entry.handlers.presence || []).forEach((fn) => fn(entry.presenceState));
        } else if (msg.event === 'presence_diff' && msg.payload) {
          entry.presenceState = mergePresenceDiff(entry.presenceState, msg.payload);
          (entry.handlers.presence || []).forEach((fn) => fn(entry.presenceState));
        } else if (msg.event === 'postgres_changes' && msg.payload) {
          (entry.handlers.postgres || []).forEach((fn) => fn(msg.payload.data || msg.payload));
        }
      };

      ws.onclose = () => {
        clearInterval(hbTimer);
        ws = null;
        if (manuallyClosed) { setConnStatus('offline'); return; }
        setConnStatus('reconnecting');
        const delay = Math.min(15000, 1000 * Math.pow(1.7, reconnectAttempt++));
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          if (channels.size > 0) connect();
        }, delay);
      };

      ws.onerror = () => {
        setConnStatus('reconnecting');
      };
      return true;
    }

    function subscribe(topic, opts = {}) {
      let entry = channels.get(topic);
      if (!entry) {
        entry = { handlers: {}, presenceState: {}, trackPayload: opts.track || null, pgFilter: opts.pgFilter || null };
        channels.set(topic, entry);
      } else {
        if (opts.track) entry.trackPayload = opts.track;
        if (opts.pgFilter) entry.pgFilter = opts.pgFilter;
      }
      if (ws && ws.readyState === WebSocket.OPEN) {
        joinTopicOnSocket(topic, entry);
      } else {
        connect();
      }
      return {
        onBroadcast(evName, fn) {
          const k = `broadcast:${evName}`;
          entry.handlers[k] = entry.handlers[k] || [];
          entry.handlers[k].push(fn);
        },
        onPresence(fn) {
          entry.handlers.presence = entry.handlers.presence || [];
          entry.handlers.presence.push(fn);
        },
        onPostgres(fn) {
          entry.handlers.postgres = entry.handlers.postgres || [];
          entry.handlers.postgres.push(fn);
        },
        sendBroadcast(evName, payload) {
          return sendRaw({
            topic: `realtime:${topic}`,
            event: 'broadcast',
            payload: { type: 'broadcast', event: evName, payload },
            ref: nextRef()
          });
        },
        track(payload) {
          entry.trackPayload = payload;
          return sendRaw({
            topic: `realtime:${topic}`,
            event: 'presence',
            payload: { type: 'track', payload },
            ref: nextRef()
          });
        },
        leave() {
          channels.delete(topic);
          sendRaw({ topic: `realtime:${topic}`, event: 'phx_leave', payload: {}, ref: nextRef() });
        }
      };
    }

    function disconnect() {
      manuallyClosed = true;
      clearInterval(hbTimer);
      clearTimeout(reconnectTimer);
      channels.clear();
      if (ws) { try { ws.close(); } catch (e) {} ws = null; }
      setConnStatus('offline');
    }

    return {
      connect,
      subscribe,
      disconnect,
      onStatusChange(fn) { statusCb = fn; },
      isConnected: () => !!(ws && ws.readyState === WebSocket.OPEN)
    };
  })();

  KD.Cloud = {
    isConfigured,
    getTurnstileSiteKey,
    isAuthenticated: () => !!(session && session.access_token && session.user),
    hasCachedSession: () => !!(session && session.refresh_token),
    getUser: () => (session && session.user) || null,
    restoreSession,
    checkUsernameAvailable,
    validateEmail,
    formatAuthError,
    resendConfirmationEmail,
    signUp,
    signIn,
    signOut,
    sendPasswordReset,
    deleteOwnAccount,
    fetchOwnProfile,
    saveProfileToCloud,
    submitRaceResult,
    recordRace,
    fetchOwnRaces,
    fetchLeaderboard,
    createRoom,
    joinRoomByCode,
    fetchRoomState,
    updateParticipantState,
    leaveRoom,
    cancelRoom,
    startRoomCountdown,
    markRoomRacing,
    finishMultiplayerRace,
    findPublicPlayerByUsername,
    sendInvitation,
    fetchMyInvitations,
    respondInvitation,
    Realtime: realtime
  };
})(window.KeyDrift);
