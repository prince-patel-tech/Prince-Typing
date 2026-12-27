/* ══════════════════════════════════════════════════════════════
   KeyDrift v3.1.0 — js/device.js
   Automatic Responsive Device, Orientation, Input & Virtual
   Keyboard Detection (Mobile / Tablet / Desktop, Portrait/Landscape,
   Touch/Pointer, visualViewport soft-keyboard state).
   ══════════════════════════════════════════════════════════════ */
window.KeyDrift = window.KeyDrift || {};

(function (KD) {
  'use strict';

  const listeners = new Set();
  let state = {
    device: 'desktop',
    orientation: 'landscape',
    input: 'pointer',
    kbOpen: false,
    width: window.innerWidth || 1280,
    height: window.innerHeight || 720,
    vvHeight: (window.visualViewport && window.visualViewport.height) || window.innerHeight || 720
  };
  let baseHeight = window.innerHeight || 720;
  let lastWidth = window.innerWidth || 1280;
  let resizeTimer = null;

  function detect() {
    const w = window.innerWidth || document.documentElement.clientWidth || 1280;
    const h = window.innerHeight || document.documentElement.clientHeight || 720;
    const vv = window.visualViewport;
    const vvH = vv ? vv.height : h;
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const hasTouch = isCoarse || (navigator.maxTouchPoints || 0) > 0;

    // Detect orientation change to reset baseline height cleanly
    if (Math.abs(w - lastWidth) > 120) {
      baseHeight = Math.max(h, vvH);
      lastWidth = w;
    } else if (vvH > baseHeight) {
      baseHeight = vvH;
    }

    const orientation = w >= h ? 'landscape' : 'portrait';
    let device = 'desktop';
    const minDim = Math.min(w, h);
    if (w <= 640 || h <= 500 || (isCoarse && minDim <= 520)) {
      device = 'mobile';
    } else if (w <= 1024 || (isCoarse && minDim <= 900)) {
      device = 'tablet';
    }

    // Soft keyboard heuristic for touch devices (Android Chrome + iOS Safari)
    const active = document.activeElement;
    const isTypingFocused = !!(active && (active.id === 'hidden-input' || active.tagName === 'INPUT' || active.tagName === 'TEXTAREA'));
    const heightDrop = baseHeight - vvH;
    const kbOpen = hasTouch && isTypingFocused && heightDrop > Math.max(120, baseHeight * 0.2);

    const next = {
      device,
      orientation,
      input: isCoarse ? 'touch' : 'pointer',
      kbOpen,
      width: Math.round(w),
      height: Math.round(h),
      vvHeight: Math.round(vvH)
    };

    const changed =
      next.device !== state.device ||
      next.orientation !== state.orientation ||
      next.input !== state.input ||
      next.kbOpen !== state.kbOpen ||
      Math.abs(next.vvHeight - state.vvHeight) > 8;

    state = next;
    applyDom();
    if (changed) {
      listeners.forEach((fn) => {
        try { fn(Object.assign({}, state)); } catch (e) {}
      });
    }
  }

  function applyDom() {
    const root = document.documentElement;
    root.setAttribute('data-device', state.device);
    root.setAttribute('data-orientation', state.orientation);
    root.setAttribute('data-input', state.input);
    root.setAttribute('data-kb-open', state.kbOpen ? 'true' : 'false');
    root.style.setProperty('--app-vv-height', `${state.vvHeight}px`);
  }

  function scheduleDetect() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(detect, 60);
  }

  function init() {
    baseHeight = window.innerHeight || 720;
    lastWidth = window.innerWidth || 1280;
    detect();
    window.addEventListener('resize', scheduleDetect, { passive: true });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        baseHeight = Math.max(window.innerHeight || 0, (window.visualViewport && window.visualViewport.height) || 0) || baseHeight;
        lastWidth = window.innerWidth || lastWidth;
        detect();
      }, 220);
    }, { passive: true });
    document.addEventListener('focusin', () => setTimeout(detect, 160), true);
    document.addEventListener('focusout', () => setTimeout(detect, 160), true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', detect, { passive: true });
      window.visualViewport.addEventListener('scroll', scheduleDetect, { passive: true });
    }
  }

  KD.Device = {
    init,
    detect,
    get: () => Object.assign({}, state),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})(window.KeyDrift);
