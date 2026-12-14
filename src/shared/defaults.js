(function (globalScope) {
  'use strict';

  const DEFAULT_SHORTCUT = Object.freeze({
    key: 'z',
    code: 'KeyZ',
    shift: true,
    ctrl: false,
    alt: false,
    meta: false
  });

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    disabledDomains: [],
    shortcut: DEFAULT_SHORTCUT,
    delaySeconds: 1.5
  });

  function clampDelaySeconds(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return DEFAULT_SETTINGS.delaySeconds;
    return Math.min(60, Math.round(num * 100) / 100);
  }

  function normalizeShortcut(raw) {
    if (!raw || typeof raw !== 'object') {
      return { ...DEFAULT_SHORTCUT };
    }
    const key = typeof raw.key === 'string' && raw.key.trim() ? raw.key.trim().toLowerCase() : DEFAULT_SHORTCUT.key;
    const code = typeof raw.code === 'string' && raw.code.trim() ? raw.code.trim() : '';
    return {
      key,
      code,
      shift: Boolean(raw.shift),
      ctrl: Boolean(raw.ctrl),
      alt: Boolean(raw.alt),
      meta: Boolean(raw.meta)
    };
  }

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const disabledDomains = Array.isArray(source.disabledDomains)
      ? Array.from(new Set(source.disabledDomains.filter((d) => typeof d === 'string' && d.trim()).map((d) => d.trim().toLowerCase())))
      : [];

    return {
      enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_SETTINGS.enabled,
      disabledDomains,
      shortcut: normalizeShortcut(source.shortcut),
      delaySeconds: source.delaySeconds === undefined ? DEFAULT_SETTINGS.delaySeconds : clampDelaySeconds(source.delaySeconds)
    };
  }

  function formatKeyLabel(shortcut) {
    const sc = normalizeShortcut(shortcut);
    if (sc.code && sc.code.startsWith('Key') && sc.code.length === 4) {
      return sc.code.slice(3).toUpperCase();
    }
    if (sc.code && sc.code.startsWith('Digit') && sc.code.length === 6) {
      return sc.code.slice(5);
    }
    if (sc.key === ' ') return 'Space';
    return sc.key.length === 1 ? sc.key.toUpperCase() : sc.key;
  }

  function formatShortcutKeys(shortcut) {
    const sc = normalizeShortcut(shortcut);
    const parts = [];
    if (sc.ctrl) parts.push('Ctrl');
    if (sc.alt) parts.push('Alt');
    if (sc.shift) parts.push('Shift');
    if (sc.meta) parts.push('Meta');
    parts.push(formatKeyLabel(sc));
    return parts;
  }

  function isDefaultShortcut(shortcut) {
    const sc = normalizeShortcut(shortcut);
    return (
      sc.key === DEFAULT_SHORTCUT.key &&
      sc.code === DEFAULT_SHORTCUT.code &&
      sc.shift === DEFAULT_SHORTCUT.shift &&
      sc.ctrl === DEFAULT_SHORTCUT.ctrl &&
      sc.alt === DEFAULT_SHORTCUT.alt &&
      sc.meta === DEFAULT_SHORTCUT.meta
    );
  }

  function getSettings() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) {
        resolve(normalizeSettings(DEFAULT_SETTINGS));
        return;
      }
      chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve(normalizeSettings(DEFAULT_SETTINGS));
          return;
        }
        resolve(normalizeSettings(stored));
      });
    });
  }

  function saveSettings(partial) {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.sync) {
        resolve(normalizeSettings(partial));
        return;
      }
      getSettings().then((current) => {
        const next = normalizeSettings({ ...current, ...partial });
        chrome.storage.sync.set(next, () => {
          resolve(next);
        });
      });
    });
  }

  globalScope.LinkLabDefaults = {
    DEFAULT_SHORTCUT,
    DEFAULT_SETTINGS,
    clampDelaySeconds,
    normalizeShortcut,
    normalizeSettings,
    formatShortcutKeys,
    isDefaultShortcut,
    getSettings,
    saveSettings
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
