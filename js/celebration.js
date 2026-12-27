/* ══════════════════════════════════════════════════════════════
   KeyDrift v4.0.0 — js/celebration.js
   Subtle, premium winner & milestone celebrations:
   - Fires ONLY for multiplayer wins, Rank #1, PB records, level-ups,
     or achievement unlocks — NEVER on ordinary keystrokes!
   - Capped at 52 CSS particles, auto-cleaned after 2.6 seconds.
   - Respects reducedMotion setting & OS prefers-reduced-motion.
   ══════════════════════════════════════════════════════════════ */
window.KeyDrift = window.KeyDrift || {};

(function (KD) {
  'use strict';

  let hideTimer = null;
  let container = null;

  function prefersReduced() {
    if (document.documentElement.getAttribute('data-reduced-motion') === 'true') return true;
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function ensureContainer() {
    if (!container) {
      container = document.createElement('div');
      container.id = 'celebration-overlay';
      container.className = 'celebration-overlay';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    return container;
  }

  function clear() {
    clearTimeout(hideTimer);
    if (container) container.innerHTML = '';
  }

  function trigger({ title = 'Milestone Unlocked!', subtitle = '', icon = '🏆', vehicleId = '', livery = null } = {}) {
    const wrap = ensureContainer();
    clear();

    const card = document.createElement('div');
    card.className = 'celebration-card';
    card.setAttribute('role', 'status');

    const badge = document.createElement('div');
    badge.className = 'celebration-badge';
    badge.textContent = icon;
    card.appendChild(badge);

    const copy = document.createElement('div');
    copy.className = 'celebration-copy';
    const st = document.createElement('strong');
    st.textContent = title;
    const sm = document.createElement('small');
    sm.textContent = subtitle;
    copy.appendChild(st);
    if (subtitle) copy.appendChild(sm);
    card.appendChild(copy);

    if (vehicleId && KD.Vehicles && KD.Vehicles.renderVehicleSvg) {
      const carSpan = document.createElement('span');
      carSpan.style.marginLeft = 'auto';
      carSpan.innerHTML = KD.Vehicles.renderVehicleSvg(vehicleId, livery, { width: 58, height: 20 });
      card.appendChild(carSpan);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-sm btn-ghost';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Dismiss celebration');
    closeBtn.addEventListener('click', clear);
    card.appendChild(closeBtn);

    wrap.appendChild(card);

    if (!prefersReduced()) {
      const colors = ['#C89B3C', '#E0B85C', '#34D399', '#60A5FA', '#F472B6', '#F59E0B'];
      const count = 48;
      for (let i = 0; i < count; i++) {
        const piece = document.createElement('span');
        piece.className = 'confetti-piece';
        const leftPct = 10 + Math.random() * 80;
        const dx = Math.round((Math.random() - 0.5) * 260);
        const dy = Math.round(520 + Math.random() * 340);
        const rot = Math.round((Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540));
        const dur = (1.7 + Math.random() * 0.9).toFixed(2);
        piece.style.left = `${leftPct}%`;
        piece.style.top = '-12px';
        piece.style.background = colors[i % colors.length];
        piece.style.setProperty('--dx', `${dx}px`);
        piece.style.setProperty('--dy', `${dy}px`);
        piece.style.setProperty('--rot', `${rot}deg`);
        piece.style.setProperty('--dur', `${dur}s`);
        piece.style.animationDelay = `${(Math.random() * 0.25).toFixed(2)}s`;
        wrap.appendChild(piece);
      }
    }

    hideTimer = setTimeout(clear, 4200);
  }

  KD.Celebration = { trigger, clear };
})(window.KeyDrift);
