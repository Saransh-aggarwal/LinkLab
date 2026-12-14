(function () {
  'use strict';

  if (globalThis.__linkLabLoaded) return;
  globalThis.__linkLabLoaded = true;

  const defaults = globalThis.LinkLabDefaults;
  if (!defaults) return;

  const MIN_MOVE_PX = 6;

  let settings = defaults.normalizeSettings(defaults.DEFAULT_SETTINGS);
  let lastClientX = 0;
  let lastClientY = 0;
  let hasPointer = false;
  let dragState = null;

  defaults.getSettings().then((loaded) => {
    settings = loaded;
  });

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'sync') return;
      const merged = { ...settings };
      for (const [k, change] of Object.entries(changes)) {
        merged[k] = change.newValue;
      }
      settings = defaults.normalizeSettings(merged);
    });
  }

  function isEditableTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return target.isContentEditable;
  }

  function isSiteEnabled() {
    if (!settings.enabled) return false;
    const host = (window.location.hostname || '').toLowerCase();
    if (!host) return true;
    return !settings.disabledDomains.includes(host);
  }

  function matchesShortcutKeyDown(e) {
    const sc = settings.shortcut;
    if (Boolean(e.shiftKey) !== sc.shift) return false;
    if (Boolean(e.ctrlKey) !== sc.ctrl) return false;
    if (Boolean(e.altKey) !== sc.alt) return false;
    if (Boolean(e.metaKey) !== sc.meta) return false;

    if (sc.code && e.code) {
      return e.code === sc.code;
    }
    return typeof e.key === 'string' && e.key.toLowerCase() === sc.key;
  }

  function isShortcutReleaseKey(e) {
    const sc = settings.shortcut;
    if (sc.shift && e.key === 'Shift') return true;
    if (sc.ctrl && e.key === 'Control') return true;
    if (sc.alt && e.key === 'Alt') return true;
    if (sc.meta && e.key === 'Meta') return true;
    if (sc.code && e.code === sc.code) return true;
    return typeof e.key === 'string' && e.key.toLowerCase() === sc.key;
  }

  function snapshotVisibleLinks() {
    const anchors = document.querySelectorAll('a[href]');
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const items = [];

    for (let i = 0; i < anchors.length; i += 1) {
      const a = anchors[i];
      const href = a.href;
      if (!href || (!href.startsWith('http://') && !href.startsWith('https://'))) continue;

      const rect = a.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      if (a.offsetParent === null) {
        const style = window.getComputedStyle(a);
        if (style.position !== 'fixed' && style.position !== 'sticky') continue;
      }

      items.push({
        url: href,
        left: rect.left + scrollX,
        top: rect.top + scrollY,
        right: rect.right + scrollX,
        bottom: rect.bottom + scrollY
      });
    }

    return items;
  }

  function createOverlayDom() {
    const host = document.createElement('div');
    host.id = 'linklab-root';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;margin:0;padding:0;';

    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
      }
      .ll-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      }
      .ll-box {
        position: fixed;
        border: 1.5px solid rgba(37, 99, 235, 0.78);
        background: rgba(37, 99, 235, 0.09);
        border-radius: 10px;
        box-sizing: border-box;
      }
      .ll-highlight {
        position: fixed;
        border: 1.5px solid rgba(37, 99, 235, 0.72);
        background: rgba(37, 99, 235, 0.08);
        border-radius: 6px;
        box-sizing: border-box;
      }
      .ll-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        border: 2px solid #2563EB;
        background: rgba(37, 99, 235, 0.14);
        box-shadow: 0 2px 8px rgba(37, 99, 235, 0.25);
        box-sizing: border-box;
        will-change: transform;
      }
      .ll-badge {
        position: fixed;
        top: 0;
        left: 0;
        background: rgba(15, 23, 42, 0.86);
        color: #FFFFFF;
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        padding: 5px 10px;
        border-radius: 9999px;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.2);
        white-space: nowrap;
        will-change: transform;
      }
    `;

    const layer = document.createElement('div');
    layer.className = 'll-layer';

    const highlightsContainer = document.createElement('div');
    const box = document.createElement('div');
    box.className = 'll-box';

    const cursor = document.createElement('div');
    cursor.className = 'll-cursor';

    const badge = document.createElement('div');
    badge.className = 'll-badge';
    badge.textContent = '0 links · release to open';

    layer.appendChild(highlightsContainer);
    layer.appendChild(box);
    layer.appendChild(cursor);
    layer.appendChild(badge);
    shadow.appendChild(style);
    shadow.appendChild(layer);

    document.documentElement.appendChild(host);

    return { host, highlightsContainer, box, cursor, badge, highlightPool: [] };
  }

  function renderFrame() {
    if (!dragState) return;
    dragState.rafId = 0;

    const { startDocX, startDocY, curDocX, curDocY, curClientX, curClientY, links, dom } = dragState;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    dom.cursor.style.transform = `translate3d(${curClientX - 9}px, ${curClientY - 9}px, 0)`;

    const docLeft = Math.min(startDocX, curDocX);
    const docRight = Math.max(startDocX, curDocX);
    const docTop = Math.min(startDocY, curDocY);
    const docBottom = Math.max(startDocY, curDocY);

    const viewLeft = docLeft - scrollX;
    const viewTop = docTop - scrollY;
    const boxWidth = docRight - docLeft;
    const boxHeight = docBottom - docTop;

    dom.box.style.left = `${viewLeft}px`;
    dom.box.style.top = `${viewTop}px`;
    dom.box.style.width = `${boxWidth}px`;
    dom.box.style.height = `${boxHeight}px`;

    const seenUrls = new Set();
    const matchedRects = [];

    for (let i = 0; i < links.length; i += 1) {
      const link = links[i];
      if (
        link.right >= docLeft &&
        link.left <= docRight &&
        link.bottom >= docTop &&
        link.top <= docBottom
      ) {
        matchedRects.push(link);
        seenUrls.add(link.url);
      }
    }

    dragState.selectedUrls = Array.from(seenUrls);

    const pool = dom.highlightPool;
    for (let i = 0; i < matchedRects.length; i += 1) {
      let el = pool[i];
      if (!el) {
        el = document.createElement('div');
        el.className = 'll-highlight';
        dom.highlightsContainer.appendChild(el);
        pool.push(el);
      }
      const r = matchedRects[i];
      el.style.display = 'block';
      el.style.left = `${r.left - scrollX - 2}px`;
      el.style.top = `${r.top - scrollY - 2}px`;
      el.style.width = `${r.right - r.left + 4}px`;
      el.style.height = `${r.bottom - r.top + 4}px`;
    }
    for (let i = matchedRects.length; i < pool.length; i += 1) {
      pool[i].style.display = 'none';
    }

    const count = dragState.selectedUrls.length;
    if (dragState.locked) {
      dom.badge.textContent = count === 0
        ? 'Move to select · Esc cancels'
        : count === 1
          ? '1 link · click to open'
          : `${count} links · click to open`;
    } else {
      dom.badge.textContent = count === 1 ? '1 link · release to open' : `${count} links · release to open`;
    }

    const badgeLeft = Math.min(window.innerWidth - 165, Math.max(8, curClientX + 14));
    const badgeTop = Math.min(window.innerHeight - 32, Math.max(8, curClientY + 14));
    dom.badge.style.transform = `translate3d(${badgeLeft}px, ${badgeTop}px, 0)`;
  }

  function scheduleRender() {
    if (!dragState || dragState.rafId !== 0) return;
    dragState.rafId = window.requestAnimationFrame(renderFrame);
  }

  function injectCursorStyle() {
    const style = document.createElement('style');
    style.id = 'linklab-cursor-style';
    style.textContent = '*, *::before, *::after { cursor: none !important; }';
    document.documentElement.appendChild(style);
    return style;
  }

  function suppressNextClick() {
    const handler = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    window.addEventListener('click', handler, { capture: true, once: true });
    setTimeout(() => {
      window.removeEventListener('click', handler, { capture: true });
    }, 150);
  }

  function onLockedMouseDown(e) {
    if (!dragState || !dragState.locked) return;
    if (e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClick();
      teardownSelection(false);
    }
  }

  function onLockedContextMenu(e) {
    if (!dragState || !dragState.locked) return;
    e.preventDefault();
    e.stopPropagation();
    teardownSelection(true);
  }

  function startSelection() {
    const startClientX = hasPointer ? lastClientX : Math.round(window.innerWidth / 2);
    const startClientY = hasPointer ? lastClientY : Math.round(window.innerHeight / 2);
    const cursorStyleEl = injectCursorStyle();

    dragState = {
      hasAnchor: hasPointer,
      locked: false,
      startClientX,
      startClientY,
      curClientX: startClientX,
      curClientY: startClientY,
      startDocX: startClientX + window.scrollX,
      startDocY: startClientY + window.scrollY,
      curDocX: startClientX + window.scrollX,
      curDocY: startClientY + window.scrollY,
      links: snapshotVisibleLinks(),
      dom: createOverlayDom(),
      cursorStyleEl,
      selectedUrls: [],
      rafId: 0
    };

    window.addEventListener('scroll', scheduleRender, { capture: true, passive: true });
    window.addEventListener('mousedown', onLockedMouseDown, true);
    window.addEventListener('contextmenu', onLockedContextMenu, true);
    renderFrame();
  }

  function teardownSelection(cancelled) {
    if (!dragState) return;

    window.removeEventListener('scroll', scheduleRender, true);
    window.removeEventListener('mousedown', onLockedMouseDown, true);
    window.removeEventListener('contextmenu', onLockedContextMenu, true);
    if (dragState.rafId !== 0) {
      window.cancelAnimationFrame(dragState.rafId);
    }

    if (dragState.cursorStyleEl && dragState.cursorStyleEl.parentNode) {
      dragState.cursorStyleEl.parentNode.removeChild(dragState.cursorStyleEl);
    }

    const movedDist = Math.hypot(
      dragState.curClientX - dragState.startClientX,
      dragState.curClientY - dragState.startClientY
    );
    const urls = !cancelled && movedDist >= MIN_MOVE_PX ? dragState.selectedUrls : [];

    if (dragState.dom && dragState.dom.host && dragState.dom.host.parentNode) {
      dragState.dom.host.parentNode.removeChild(dragState.dom.host);
    }

    dragState = null;

    if (urls.length > 0 && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'OPEN_LINKS',
        urls,
        delayMs: Math.round(settings.delaySeconds * 1000)
      });
    }
  }

  function onMouseMove(e) {
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    hasPointer = true;

    if (!dragState) return;
    if (!dragState.hasAnchor) {
      dragState.hasAnchor = true;
      dragState.startClientX = e.clientX;
      dragState.startClientY = e.clientY;
      dragState.startDocX = e.clientX + window.scrollX;
      dragState.startDocY = e.clientY + window.scrollY;
    }
    dragState.curClientX = e.clientX;
    dragState.curClientY = e.clientY;
    dragState.curDocX = e.clientX + window.scrollX;
    dragState.curDocY = e.clientY + window.scrollY;
    scheduleRender();
  }

  function onKeyDown(e) {
    if (dragState && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      teardownSelection(true);
      return;
    }

    if (dragState && dragState.locked) {
      if (e.key === 'Enter' || (!e.repeat && matchesShortcutKeyDown(e))) {
        e.preventDefault();
        e.stopPropagation();
        teardownSelection(false);
      }
      return;
    }

    if (dragState || e.repeat) return;
    if (isEditableTarget(e.target)) return;
    if (!isSiteEnabled()) return;
    if (!matchesShortcutKeyDown(e)) return;

    e.preventDefault();
    startSelection();
  }

  function onKeyUp(e) {
    if (!dragState || dragState.locked) return;
    if (isShortcutReleaseKey(e)) {
      const movedDist = Math.hypot(
        dragState.curClientX - dragState.startClientX,
        dragState.curClientY - dragState.startClientY
      );
      if (movedDist >= MIN_MOVE_PX) {
        teardownSelection(false);
      } else {
        dragState.locked = true;
        renderFrame();
      }
    }
  }

  function onCancel() {
    if (dragState) {
      teardownSelection(true);
    }
  }

  window.addEventListener('mousemove', onMouseMove, { capture: true, passive: true });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onCancel);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onCancel();
  });
})();
