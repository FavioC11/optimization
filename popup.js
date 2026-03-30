// ── Time Alert – Popup ────────────────────────────────────────────────────────

function formatTime(seconds) {
  if (seconds < 60)  return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

async function getLimits() {
  return new Promise(resolve => {
    chrome.storage.sync.get(["limits"], r => resolve(r.limits || {}));
  });
}

async function renderPopup() {
  const [current, limits] = await Promise.all([
    new Promise(resolve => chrome.runtime.sendMessage({ type: "GET_CURRENT" }, resolve)),
    getLimits()
  ]);

  // ── Current domain card ───────────────────────────────────────────────────
  const domainEl   = document.getElementById("current-domain");
  const timeEl     = document.getElementById("current-time");
  const limitEl    = document.getElementById("current-limit");
  const progressEl = document.getElementById("progress-bar");

  const { domain, seconds, data } = current;

  domainEl.textContent = domain || "Sin sitio activo";
  timeEl.textContent   = formatTime(seconds || 0);

  const DEFAULT_LIMIT = 30;
  if (domain) {
    const limitMins = limits[domain] ?? DEFAULT_LIMIT;
    const pct       = Math.min((seconds / (limitMins * 60)) * 100, 100);
    limitEl.textContent = `Límite: ${limitMins} min`;
    progressEl.style.width = `${pct}%`;
    progressEl.className   = "progress-bar" +
      (pct >= 100 ? " danger" : pct >= 75 ? " warn" : "");
  } else {
    limitEl.textContent    = "";
    progressEl.style.width = "0%";
  }

  // ── Site list ─────────────────────────────────────────────────────────────
  const listEl = document.getElementById("site-list");
  listEl.innerHTML = "";

  const entries = Object.entries(data || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  if (entries.length === 0) {
    listEl.innerHTML = '<li class="empty">No hay datos para hoy.</li>';
    return;
  }

  const maxSec = entries[0][1];

  for (const [site, secs] of entries) {
    const limitMins = limits[site] ?? DEFAULT_LIMIT;
    const pct       = Math.round(Math.min((secs / (limitMins * 60)) * 100, 100));
    const barPct    = Math.round((secs / maxSec) * 100);

    const li = document.createElement("li");
    li.className = "site-item";
    li.innerHTML = `
      <span class="site-name" title="${site}">${site}</span>
      <div class="site-bar-wrap"><div class="site-bar" style="width:${barPct}%"></div></div>
      <span class="site-time">${formatTime(secs)} / ${limitMins}m (${pct}%)</span>
      <button class="btn-reset" data-domain="${site}" title="Borrar">✕</button>
    `;
    listEl.appendChild(li);
  }

  // Reset individual domain
  listEl.querySelectorAll(".btn-reset").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const d = e.currentTarget.dataset.domain;
      await chrome.runtime.sendMessage({ type: "RESET_DOMAIN", domain: d });
      renderPopup();
    });
  });
}

// ── Buttons ───────────────────────────────────────────────────────────────────

document.getElementById("btn-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("btn-reset-all").addEventListener("click", async () => {
  if (confirm("¿Borrar todos los datos de hoy?")) {
    await chrome.runtime.sendMessage({ type: "RESET_ALL" });
    renderPopup();
  }
});

// ── Init ──────────────────────────────────────────────────────────────────────
renderPopup();

// Refresh every 5 s while popup is open
setInterval(renderPopup, 5000);
