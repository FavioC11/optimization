// ── Time Alert – Content Script ───────────────────────────────────────────────
// Receives TIME_ALERT messages from the background and shows an in-page banner.

(function () {
  "use strict";

  let bannerEl = null;
  let hideTimer = null;

  function showBanner(domain, minutes, limit) {
    if (!bannerEl) {
      bannerEl = document.createElement("div");
      bannerEl.id = "time-alert-banner";
      document.body.appendChild(bannerEl);
    }

    bannerEl.innerHTML = `
      <div class="ta-icon">⏰</div>
      <div class="ta-text">
        <strong>¡Lleva ${minutes} min en ${domain}!</strong>
        <span>Límite configurado: ${limit} min. ¿Tomas un descanso?</span>
      </div>
      <button class="ta-close" aria-label="Cerrar">✕</button>
    `;

    bannerEl.classList.remove("ta-hidden");
    bannerEl.classList.add("ta-visible");

    bannerEl.querySelector(".ta-close").addEventListener("click", hideBanner);

    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideBanner, 12000); // auto-hide after 12 s
  }

  function hideBanner() {
    if (!bannerEl) return;
    bannerEl.classList.remove("ta-visible");
    bannerEl.classList.add("ta-hidden");
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "TIME_ALERT") {
      showBanner(msg.domain, msg.minutes, msg.limit);
    }
  });
})();
