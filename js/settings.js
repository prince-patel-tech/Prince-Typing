/* ══════════════════════════════════════════════════════════════
   KeyDrift v4.0.0 — js/settings.js
   Applies 30 distinct themes (with live hover/tap preview),
   separate UI & Typing fonts, font size/weight/line-height,
   INDEPENDENT Character Spacing (letter-spacing) & Word Spacing
   (word-spacing / column-gap), complete Reset to Default
   (Prince Royale), and 2-option audio ('mechanical' | 'off').
   ══════════════════════════════════════════════════════════════ */
window.KeyDrift = window.KeyDrift || {};

(function (KD) {
  'use strict';

  let previewingId = null;

  const DEFAULT_SETTINGS = {
    theme: 'prince-royale',
    uiFont: 'Inter',
    typingFont: 'JetBrains Mono',
    fontSize: 26,
    fontWeight: 400,
    lineHeight: 1.75,
    letterSpacing: 0.01,
    wordSpacing: 0.45,
    caretStyle: 'line',
    smoothCaret: true,
    soundMode: 'mechanical',
    soundVolume: 0.65,
    visualEffects: true,
    backspaceLock: false,
    driftTrack: true,
    practiceMode: false,
    ghostMode: 'pb',
    reducedMotion: false,
    fullscreenPref: false,
    examTargetWpm: 35,
    examTolerance: 5,
    lastMode: 'time',
    lastTime: 30,
    lastWords: 25,
    lastLang: 'en200',
    lastDifficulty: 'medium',
    lastCategory: 'common',
    lastPunct: false,
    lastNums: false,
    favoriteThemes: [],
    recentThemes: ['prince-royale']
  };

  const CHAR_SPACING_PRESETS = { compact: -0.01, normal: 0.01, relaxed: 0.05 };
  const WORD_SPACING_PRESETS = { compact: 0.28, normal: 0.45, relaxed: 0.78 };

  function getDefaultSettings() {
    return Object.assign({}, DEFAULT_SETTINGS, {
      favoriteThemes: [],
      recentThemes: ['prince-royale']
    });
  }

  function applyThemeDom(themeId) {
    const valid = KD.Data.THEMES.find((t) => t.id === themeId) || KD.Data.THEMES[0];
    document.documentElement.setAttribute('data-theme', valid.id);
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', valid.themeColor);
    const dot = document.getElementById('header-theme-dot');
    if (dot) dot.style.background = valid.swatches[2];
    return valid;
  }

  function previewTheme(themeId) {
    previewingId = themeId;
    return applyThemeDom(themeId);
  }

  function clearPreview(savedThemeId) {
    previewingId = null;
    return applyThemeDom(savedThemeId);
  }

  function applyTypography(settings) {
    if (!settings) return;
    const root = document.documentElement.style;
    const uiObj = (KD.Data.UI_FONTS || []).find((f) => f.id === settings.uiFont) || KD.Data.UI_FONTS[0];
    const typingObj = (KD.Data.TYPING_FONTS || []).find((f) => f.id === settings.typingFont) || KD.Data.TYPING_FONTS[0];

    if (uiObj) root.setProperty('--user-ui-font', uiObj.stack);
    if (typingObj) root.setProperty('--user-typing-font', typingObj.stack);

    const sz = Math.max(18, Math.min(42, Number(settings.fontSize) || 26));
    const fw = [400, 500, 600, 700].includes(Number(settings.fontWeight)) ? Number(settings.fontWeight) : 400;
    const lh = Math.max(1.4, Math.min(2.2, Number(settings.lineHeight) || 1.75));
    const lsRaw = Number(settings.letterSpacing);
    const ls = Number.isFinite(lsRaw) ? Math.max(-0.02, Math.min(0.15, lsRaw)) : 0.01;
    const wsRaw = Number(settings.wordSpacing);
    const ws = Number.isFinite(wsRaw) ? Math.max(0.18, Math.min(1.4, wsRaw)) : 0.45;

    root.setProperty('--typing-size', `${sz}px`);
    root.setProperty('--typing-weight', String(fw));
    root.setProperty('--typing-lh', String(lh));
    root.setProperty('--typing-ls', `${ls}em`);
    root.setProperty('--typing-ws', `${ws}em`);

    const prev = document.getElementById('font-live-preview');
    if (prev) {
      prev.style.fontFamily = typingObj ? typingObj.stack : 'monospace';
      prev.style.fontSize = `${Math.min(sz, 32)}px`;
      prev.style.fontWeight = String(fw);
      prev.style.lineHeight = String(lh);
      prev.style.letterSpacing = `${ls}em`;
      // Convert flex column-gap offset to equivalent CSS word-spacing preview
      prev.style.wordSpacing = `${Math.max(-0.15, ws - 0.25).toFixed(2)}em`;
    }

    if (KD.TypingEngine && KD.TypingEngine.refreshCaret) {
      requestAnimationFrame(() => KD.TypingEngine.refreshCaret());
    }
  }

  function resetTypography(settings) {
    settings.uiFont = DEFAULT_SETTINGS.uiFont;
    settings.typingFont = DEFAULT_SETTINGS.typingFont;
    settings.fontSize = DEFAULT_SETTINGS.fontSize;
    settings.fontWeight = DEFAULT_SETTINGS.fontWeight;
    settings.lineHeight = DEFAULT_SETTINGS.lineHeight;
    settings.letterSpacing = DEFAULT_SETTINGS.letterSpacing;
    settings.wordSpacing = DEFAULT_SETTINGS.wordSpacing;
    settings.caretStyle = DEFAULT_SETTINGS.caretStyle;
    settings.smoothCaret = DEFAULT_SETTINGS.smoothCaret;
    applyTypography(settings);
  }

  function resetSpacing(settings) {
    settings.letterSpacing = DEFAULT_SETTINGS.letterSpacing;
    settings.wordSpacing = DEFAULT_SETTINGS.wordSpacing;
    settings.lineHeight = DEFAULT_SETTINGS.lineHeight;
    applyTypography(settings);
  }

  function resetSound(settings) {
    settings.soundMode = DEFAULT_SETTINGS.soundMode;
    settings.soundVolume = DEFAULT_SETTINGS.soundVolume;
    applyAll(settings);
  }

  function resetRacing(settings) {
    settings.driftTrack = DEFAULT_SETTINGS.driftTrack;
    settings.practiceMode = DEFAULT_SETTINGS.practiceMode;
    settings.backspaceLock = DEFAULT_SETTINGS.backspaceLock;
    settings.ghostMode = DEFAULT_SETTINGS.ghostMode;
    settings.examTargetWpm = DEFAULT_SETTINGS.examTargetWpm;
    settings.examTolerance = DEFAULT_SETTINGS.examTolerance;
    settings.lastMode = DEFAULT_SETTINGS.lastMode;
    settings.lastTime = DEFAULT_SETTINGS.lastTime;
    settings.lastWords = DEFAULT_SETTINGS.lastWords;
    settings.lastLang = DEFAULT_SETTINGS.lastLang;
    settings.lastDifficulty = DEFAULT_SETTINGS.lastDifficulty;
    settings.lastCategory = DEFAULT_SETTINGS.lastCategory;
    settings.lastPunct = DEFAULT_SETTINGS.lastPunct;
    settings.lastNums = DEFAULT_SETTINGS.lastNums;
    settings.fullscreenPref = DEFAULT_SETTINGS.fullscreenPref;
    applyAll(settings);
  }

  function resetAllSettings(settings) {
    const keepFavs = Array.isArray(settings.favoriteThemes) ? settings.favoriteThemes.slice() : [];
    const defs = getDefaultSettings();
    Object.keys(defs).forEach((k) => { settings[k] = defs[k]; });
    settings.favoriteThemes = keepFavs;
    settings.recentThemes = ['prince-royale'];
    settings.settingsUpdatedAt = new Date().toISOString();
    previewingId = null;
    applyAll(settings);
    return settings;
  }

  function applyAll(settings) {
    if (!settings) return;
    applyThemeDom(previewingId || settings.theme);
    applyTypography(settings);

    document.documentElement.setAttribute('data-reduced-motion', settings.reducedMotion ? 'true' : 'false');
    document.documentElement.setAttribute('data-vfx', settings.visualEffects === false ? 'off' : 'on');

    const caret = document.getElementById('caret');
    if (caret) {
      caret.classList.remove('caret-line', 'caret-block', 'caret-underline', 'smooth');
      caret.classList.add('caret-' + (settings.caretStyle || 'line'));
      if (settings.smoothCaret && !settings.reducedMotion) caret.classList.add('smooth');
    }

    const track = document.getElementById('drift-track-card');
    if (track) track.hidden = !settings.driftTrack;

    const trackLbl = document.getElementById('ico-track');
    if (trackLbl) trackLbl.textContent = settings.driftTrack ? 'Track On' : 'Track Off';

    const soundMode = settings.soundMode === 'off' ? 'off' : 'mechanical';
    const soundLbl = document.getElementById('ico-sound');
    if (soundLbl) soundLbl.textContent = soundMode === 'mechanical' ? 'Mech On' : 'Sound Off';

    if (KD.Sound) {
      KD.Sound.configure({
        soundMode,
        volume: settings.soundVolume
      });
    }
  }

  KD.Settings = {
    DEFAULT_SETTINGS,
    CHAR_SPACING_PRESETS,
    WORD_SPACING_PRESETS,
    getDefaultSettings,
    applyTheme: applyThemeDom,
    previewTheme,
    clearPreview,
    applyTypography,
    resetTypography,
    resetSpacing,
    resetSound,
    resetRacing,
    resetAllSettings,
    isPreviewing: () => !!previewingId,
    getPreviewId: () => previewingId,
    applyAll
  };
})(window.KeyDrift);
