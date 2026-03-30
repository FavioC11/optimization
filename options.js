// ── Time Alert – Options page ─────────────────────────────────────────────────

const DEFAULT_LIMIT_KEY = "__default__";

let limits = {};

// ── Load ──────────────────────────────────────────────────────────────────────

async function load() {
  const result = await chrome.storage.sync.get(["limits"]);
  limits = result.limits || {};
  renderTable();
  document.getElementById("default-limit").value =
    limits[DEFAULT_LIMIT_KEY] ?? 30;
}

// ── Render table ──────────────────────────────────────────────────────────────

function renderTable() {
  const tbody = document.getElementById("limits-body");
  tbody.innerHTML = "";

  const entries = Object.entries(limits).filter(([k]) => k !== DEFAULT_LIMIT_KEY);

  if (entries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="color:#6c7086;padding:8px">Sin reglas específicas.</td></tr>';
    return;
  }

  for (const [domain, mins] of entries.sort((a,b) => a[0].localeCompare(b[0]))) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${domain}</td>
      <td>
        <input type="number" class="limit-input" data-domain="${domain}"
               value="${mins}" min="1" max="1440" style="width:70px"/>
      </td>
      <td>
        <button class="btn-delete" data-domain="${domain}" title="Eliminar">✕</button>
      </td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll(".limit-input").forEach(input => {
    input.addEventListener("change", e => {
      limits[e.target.dataset.domain] = parseInt(e.target.value, 10);
    });
  });

  tbody.querySelectorAll(".btn-delete").forEach(btn => {
    btn.addEventListener("click", e => {
      delete limits[e.currentTarget.dataset.domain];
      renderTable();
    });
  });
}

// ── Add domain ────────────────────────────────────────────────────────────────

document.getElementById("btn-add").addEventListener("click", () => {
  const domainInput = document.getElementById("new-domain");
  const limitInput  = document.getElementById("new-limit");

  let domain = domainInput.value.trim().toLowerCase().replace(/^www\./, "");
  const mins = parseInt(limitInput.value, 10);

  if (!domain || isNaN(mins) || mins < 1) return;

  limits[domain] = mins;
  domainInput.value = "";
  limitInput.value  = "30";
  renderTable();
});

// ── Save ──────────────────────────────────────────────────────────────────────

document.getElementById("btn-save").addEventListener("click", async () => {
  const defaultVal = parseInt(document.getElementById("default-limit").value, 10);
  if (!isNaN(defaultVal) && defaultVal > 0) {
    limits[DEFAULT_LIMIT_KEY] = defaultVal;
  }

  await chrome.storage.sync.set({ limits });

  const msg = document.getElementById("save-msg");
  msg.textContent = "✓ Guardado";
  msg.classList.add("show");
  setTimeout(() => msg.classList.remove("show"), 2500);
});

// ── Init ──────────────────────────────────────────────────────────────────────
load();
