(function () {
  'use strict';

  const defaults = globalThis.LinkLabDefaults;
  if (!defaults) return;

  const statusPill = document.getElementById('status-pill');
  const statusText = document.getElementById('status-text');
  const globalToggle = document.getElementById('global-toggle');
  const siteToggle = document.getElementById('site-toggle');
  const siteHostEl = document.getElementById('site-host');
  const shortcutBtn = document.getElementById('shortcut-btn');
  const shortcutKeysEl = document.getElementById('shortcut-keys');
  const shortcutHintEl = document.getElementById('shortcut-hint');
  const resetShortcutBtn = document.getElementById('reset-shortcut');
  const delayInput = document.getElementById('delay-input');
  const segBtns = Array.from(document.querySelectorAll('.seg-btn'));
  const footerHintEl = document.getElementById('footer-hint');

  let currentSettings = defaults.normalizeSettings(defaults.DEFAULT_SETTINGS);
  let activeHost = '';
  let isRecording = false;

  function renderKeycaps(container, parts) {
    container.textContent = '';
    parts.forEach((part, idx) => {
      if (idx > 0) {
        container.appendChild(document.createTextNode(' + '));
      }
      const kbd = document.createElement('kbd');
      kbd.className = 'kbd';
      kbd.textContent = part;
      container.appendChild(kbd);
    });
  }

  function renderUI() {
    const enabled = currentSettings.enabled;
    globalToggle.checked = enabled;

    const siteDisabled = activeHost ? currentSettings.disabledDomains.includes(activeHost) : false;
    const effectivelyOn = enabled && !siteDisabled;

    statusPill.classList.toggle('is-on', effectivelyOn);
    statusPill.classList.toggle('is-off', !effectivelyOn);
    statusText.textContent = effectivelyOn ? 'On' : 'Off';

    if (activeHost) {
      siteHostEl.textContent = activeHost;
      siteToggle.disabled = false;
      siteToggle.checked = !siteDisabled;
    } else {
      siteHostEl.textContent = 'Unavailable on this page';
      siteToggle.disabled = true;
      siteToggle.checked = false;
    }

    const parts = defaults.formatShortcutKeys(currentSettings.shortcut);
    if (isRecording) {
      shortcutBtn.classList.add('is-recording');
      shortcutKeysEl.textContent = 'Press keys...';
      shortcutHintEl.hidden = false;
    } else {
      shortcutBtn.classList.remove('is-recording');
      renderKeycaps(shortcutKeysEl, parts);
      shortcutHintEl.hidden = true;
    }

    resetShortcutBtn.hidden = defaults.isDefaultShortcut(currentSettings.shortcut);
    footerHintEl.textContent = `Press ${parts.join(' + ')} & move · Click to open · Esc cancels`;

    delayInput.value = String(currentSettings.delaySeconds);
    segBtns.forEach((btn) => {
      const val = Number(btn.dataset.delay);
      btn.classList.toggle('is-active', val === currentSettings.delaySeconds);
    });
  }

  function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    window.removeEventListener('keydown', onRecordKeyDown, true);
    renderUI();
  }

  function onRecordKeyDown(e) {
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      stopRecording();
      return;
    }

    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') {
      return;
    }

    const nextShortcut = defaults.normalizeShortcut({
      key: typeof e.key === 'string' ? e.key.toLowerCase() : 'z',
      code: e.code || '',
      shift: e.shiftKey,
      ctrl: e.ctrlKey,
      alt: e.altKey,
      meta: e.metaKey
    });

    isRecording = false;
    window.removeEventListener('keydown', onRecordKeyDown, true);
    defaults.saveSettings({ shortcut: nextShortcut }).then((saved) => {
      currentSettings = saved;
      renderUI();
    });
  }

  globalToggle.addEventListener('change', () => {
    defaults.saveSettings({ enabled: globalToggle.checked }).then((saved) => {
      currentSettings = saved;
      renderUI();
    });
  });

  siteToggle.addEventListener('change', () => {
    if (!activeHost) return;
    const set = new Set(currentSettings.disabledDomains);
    if (siteToggle.checked) {
      set.delete(activeHost);
    } else {
      set.add(activeHost);
    }
    defaults.saveSettings({ disabledDomains: Array.from(set) }).then((saved) => {
      currentSettings = saved;
      renderUI();
    });
  });

  shortcutBtn.addEventListener('click', () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    isRecording = true;
    renderUI();
    window.addEventListener('keydown', onRecordKeyDown, true);
  });

  resetShortcutBtn.addEventListener('click', () => {
    stopRecording();
    defaults.saveSettings({ shortcut: defaults.DEFAULT_SHORTCUT }).then((saved) => {
      currentSettings = saved;
      renderUI();
    });
  });

  segBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextDelay = defaults.clampDelaySeconds(btn.dataset.delay);
      defaults.saveSettings({ delaySeconds: nextDelay }).then((saved) => {
        currentSettings = saved;
        renderUI();
      });
    });
  });

  delayInput.addEventListener('change', () => {
    const nextDelay = defaults.clampDelaySeconds(delayInput.value);
    defaults.saveSettings({ delaySeconds: nextDelay }).then((saved) => {
      currentSettings = saved;
      renderUI();
    });
  });

  function resolveActiveTabHost() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) {
        resolve('');
        return;
      }
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if ((chrome.runtime && chrome.runtime.lastError) || !tabs || !tabs[0] || !tabs[0].url) {
          resolve('');
          return;
        }
        try {
          const parsed = new URL(tabs[0].url);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            resolve(parsed.hostname.toLowerCase());
            return;
          }
        } catch {
          // Ignore invalid/internal URLs
        }
        resolve('');
      });
    });
  }

  Promise.all([defaults.getSettings(), resolveActiveTabHost()]).then(([loaded, host]) => {
    currentSettings = loaded;
    activeHost = host;
    renderUI();
  });
})();
