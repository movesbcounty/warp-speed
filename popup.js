/**
 * MOVE Warp-Speed Register — Browser Toolbar Action Popup Controller (`popup.js`)
 *
 * Runs completely outside Lightspeed's DOM inside Chrome or Firefox's browser-action popup (`popup.html`).
 * Persists the selected operating mode (`"full"` | `"safe"` | `"off"`) to `browser.storage.local` /
 * `chrome.storage.local` (with `localStorage` fallback for standalone headless test verification),
 * triggering live `storage.onChanged` reloads on any open `register.php` tabs.
 */

(function (root) {
  "use strict";

  const namespace = root.BiciWarpSpeed;
  if (!namespace || !namespace.CONFIG || !namespace.Core) return;

  const { CONFIG, Core } = namespace;
  const STORAGE_KEY = CONFIG.storageKeys.operatingMode;
  let activeMode = CONFIG.operatingModes.defaultMode;

  function renderModeCards() {
    const listEl = document.getElementById("bici-popup-modes-list");
    if (!listEl || typeof listEl.replaceChildren !== "function" || typeof document.createElement !== "function") {
      return;
    }

    const cards = CONFIG.operatingModes.options.map((opt) => {
      const selected = opt.id === activeMode;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bici-popup-mode-card" + (selected ? " is-selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(selected));
      btn.setAttribute("data-mode", String(opt.id));

      const dot = document.createElement("span");
      dot.className = "bici-popup-radio-dot";
      dot.setAttribute("aria-hidden", "true");

      const body = document.createElement("span");
      body.className = "bici-popup-mode-body";

      const head = document.createElement("span");
      head.className = "bici-popup-mode-head";

      const title = document.createElement("span");
      title.className = "bici-popup-mode-title";
      title.textContent = String(opt.title || "");

      const pill = document.createElement("span");
      pill.className = "bici-popup-mode-pill";
      pill.textContent = String(opt.badge || "");

      const desc = document.createElement("span");
      desc.className = "bici-popup-mode-desc";
      desc.textContent = String(opt.description || "");

      head.appendChild(title);
      head.appendChild(pill);
      body.appendChild(head);
      body.appendChild(desc);
      btn.appendChild(dot);
      btn.appendChild(body);
      return btn;
    });

    listEl.replaceChildren(...cards);
  }

  function showSavedStatus(modeId) {
    const statusEl = document.getElementById("bici-popup-status");
    if (!statusEl) return;
    const modeObj = CONFIG.operatingModes.options.find((o) => o.id === modeId);
    const label = modeObj ? modeObj.title : modeId;
    statusEl.textContent = `✓ Switched to ${label}.`;
    if (statusEl.classList && typeof statusEl.classList.add === "function") {
      statusEl.classList.add("is-visible");
    }
  }

  function initPopup() {
    const badgeEl = document.getElementById("bici-popup-version-badge");
    if (badgeEl) {
      badgeEl.textContent = CONFIG.branding.badgeLabel;
    }

    const listEl = document.getElementById("bici-popup-modes-list");
    if (listEl && typeof listEl.addEventListener === "function") {
      listEl.addEventListener("click", (ev) => {
        const target = ev.target;
        const card =
          target && typeof target.closest === "function"
            ? target.closest(".bici-popup-mode-card")
            : null;
        if (!card) return;
        const chosen = Core.normalizeOperatingMode(card.getAttribute("data-mode"));
        if (chosen === activeMode) return;
        activeMode = chosen;
        renderModeCards();
        Core.writeStoredOperatingMode(STORAGE_KEY, chosen, (saved) => {
          showSavedStatus(saved);
        });
      });
    }

    Core.readStoredOperatingMode(STORAGE_KEY, CONFIG.operatingModes.defaultMode, (stored) => {
      activeMode = stored;
      renderModeCards();
    });
  }

  if (document.readyState === "loading" && typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", initPopup, { once: true });
  } else {
    initPopup();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
