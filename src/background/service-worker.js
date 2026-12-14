importScripts('../shared/defaults.js');

const { DEFAULT_SETTINGS, normalizeSettings } = globalThis.LinkLabDefaults;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeUrls(rawUrls) {
  if (!Array.isArray(rawUrls)) return [];
  const seen = new Set();
  const valid = [];
  for (const item of rawUrls) {
    if (typeof item !== 'string' || !isHttpUrl(item) || seen.has(item)) continue;
    seen.add(item);
    valid.push(item);
  }
  return valid;
}

async function openLinksSequentially(urls, delayMs, openerTab) {
  const baseIndex = openerTab && typeof openerTab.index === 'number' ? openerTab.index + 1 : undefined;
  const windowId = openerTab && typeof openerTab.windowId === 'number' ? openerTab.windowId : undefined;

  for (let i = 0; i < urls.length; i += 1) {
    if (i > 0 && delayMs > 0) {
      await sleep(delayMs);
    }

    const createProps = {
      url: urls[i],
      active: false
    };
    if (windowId !== undefined) createProps.windowId = windowId;
    if (baseIndex !== undefined) createProps.index = baseIndex + i;

    try {
      await chrome.tabs.create(createProps);
    } catch {
      // Retry without index/windowId if the opener tab was closed mid-batch
      try {
        await chrome.tabs.create({ url: urls[i], active: false });
      } catch {
        // Ignore individual tab creation failure so remaining links still open
      }
    }
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(null, (existing) => {
    if (chrome.runtime.lastError) return;
    if (!existing || Object.keys(existing).length === 0) {
      chrome.storage.sync.set(normalizeSettings(DEFAULT_SETTINGS));
    }
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'OPEN_LINKS') return false;

  const urls = sanitizeUrls(message.urls);
  const rawDelay = Number(message.delayMs);
  const delayMs = Number.isFinite(rawDelay) ? Math.min(60000, Math.max(0, Math.round(rawDelay))) : 1500;

  if (urls.length === 0) {
    sendResponse({ ok: true, count: 0 });
    return false;
  }

  openLinksSequentially(urls, delayMs, sender && sender.tab ? sender.tab : null);
  sendResponse({ ok: true, count: urls.length });
  return false;
});
