// ── Time Alert – Service Worker ──────────────────────────────────────────────
// Tracks active time per domain and fires alerts when limits are exceeded.

const TICK_INTERVAL_SECONDS = 5;       // How often we count time (seconds)
const DEFAULT_ALERT_MINUTES  = 30;     // Default limit if none configured
const ALERT_COOLDOWN_MS      = 5 * 60 * 1000; // Re-alert at most every 5 min

let activeTabId   = null;
let activeDomain  = null;
let lastTickTime  = null;
let isWindowFocused = true;

// ── Helpers ──────────────────────────────────────────────────────────────────

function extractDomain(url) {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function todayKey() {
  return new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
}

// ── Storage helpers ───────────────────────────────────────────────────────────

async function getTimeData() {
  const day = todayKey();
  const result = await chrome.storage.local.get([`time_${day}`]);
  return result[`time_${day}`] || {};
}

async function saveTimeData(data) {
  const day = todayKey();
  await chrome.storage.local.set({ [`time_${day}`]: data });
}

async function getLimits() {
  const result = await chrome.storage.sync.get(["limits"]);
  return result.limits || {};
}

async function getAlertState() {
  const result = await chrome.storage.local.get(["alertState"]);
  return result.alertState || {};
}

async function saveAlertState(state) {
  await chrome.storage.local.set({ alertState: state });
}

// ── Core: add seconds to a domain ────────────────────────────────────────────

async function addTime(domain, seconds) {
  if (!domain || seconds <= 0) return;
  const data   = await getTimeData();
  data[domain] = (data[domain] || 0) + seconds;
  await saveTimeData(data);
  await checkAlert(domain, data[domain]);
}

// ── Alert logic ───────────────────────────────────────────────────────────────

async function checkAlert(domain, totalSeconds) {
  const limits     = await getLimits();
  const limitMins  = limits[domain] ?? DEFAULT_ALERT_MINUTES;
  const limitSecs  = limitMins * 60;

  if (totalSeconds < limitSecs) return;

  const alertState = await getAlertState();
  const lastAlert  = alertState[domain] || 0;
  const now        = Date.now();

  if (now - lastAlert < ALERT_COOLDOWN_MS) return;

  // Update last alert time
  alertState[domain] = now;
  await saveAlertState(alertState);

  const minutesSpent = Math.floor(totalSeconds / 60);

  // Chrome notification
  chrome.notifications.create(`alert_${domain}_${now}`, {
    type:    "basic",
    iconUrl: "icons/icon128.png",
    title:   "⏰ Time Alert",
    message: `Llevas ${minutesSpent} minutos en ${domain}. ¡Considera tomar un descanso!`,
    priority: 2
  });

  // Notify content script in active tab
  if (activeTabId) {
    chrome.tabs.sendMessage(activeTabId, {
      type:    "TIME_ALERT",
      domain,
      minutes: minutesSpent,
      limit:   limitMins
    }).catch(() => {});
  }
}

// ── Tick: called every TICK_INTERVAL_SECONDS ──────────────────────────────────

async function tick() {
  if (!isWindowFocused || !activeDomain) return;

  const now     = Date.now();
  const elapsed = lastTickTime ? Math.min((now - lastTickTime) / 1000, TICK_INTERVAL_SECONDS * 2) : TICK_INTERVAL_SECONDS;
  lastTickTime  = now;

  await addTime(activeDomain, Math.round(elapsed));
}

// ── Tab / window listeners ────────────────────────────────────────────────────

async function updateActiveTab(tabId) {
  if (!tabId) {
    activeDomain = null;
    activeTabId  = null;
    return;
  }
  try {
    const tab = await chrome.tabs.get(tabId);
    activeTabId  = tab.id;
    activeDomain = extractDomain(tab.url);
    lastTickTime = Date.now();
  } catch {
    activeDomain = null;
    activeTabId  = null;
  }
}

chrome.tabs.onActivated.addListener(({ tabId }) => {
  updateActiveTab(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tabId === activeTabId && changeInfo.url) {
    activeDomain = extractDomain(changeInfo.url);
    lastTickTime = Date.now();
  }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  isWindowFocused = windowId !== chrome.windows.WINDOW_ID_NONE;
  if (isWindowFocused) {
    lastTickTime = Date.now();
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (tab) updateActiveTab(tab.id);
    });
  }
});

// ── Alarm (periodic tick) ─────────────────────────────────────────────────────

chrome.alarms.create("tick", { periodInMinutes: TICK_INTERVAL_SECONDS / 60 });

chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === "tick") tick();
});

// ── Message API (used by popup / options) ─────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_CURRENT") {
    getTimeData().then(data => {
      sendResponse({
        domain:  activeDomain,
        seconds: activeDomain ? (data[activeDomain] || 0) : 0,
        data
      });
    });
    return true; // async
  }

  if (msg.type === "RESET_DOMAIN") {
    getTimeData().then(async data => {
      delete data[msg.domain];
      await saveTimeData(data);
      const alertState = await getAlertState();
      delete alertState[msg.domain];
      await saveAlertState(alertState);
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "RESET_ALL") {
    saveTimeData({}).then(async () => {
      await saveAlertState({});
      sendResponse({ ok: true });
    });
    return true;
  }
});

// ── Init: grab currently active tab on startup ────────────────────────────────

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (tab) updateActiveTab(tab.id);
});
