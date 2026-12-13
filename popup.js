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

  function hasBrowserStorage() {
    return Boolean(
      typeof browser !== "undefined" &&
        browser &&
        browser.storage &&
        browser.storage.local &&
        typeof browser.storage.local.get === "function" &&
        typeof browser.storage.local.set === "function"
    );
  }

  function hasChromeStorage() {
    return Boolean(
      typeof chrome !== "undefined" &&
        chrome &&
        chrome.storage &&
        chrome.storage.local &&
        typeof chrome.storage.local.get === "function" &&
        typeof chrome.storage.local.set === "function"
    );
  }

  function loadStoredMode(callback) {
    if (hasBrowserStorage()) {
      try {
        const maybePromise = browser.storage.local.get([STORAGE_KEY]);
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(
            (res) => {
              const raw =
                res && Object.prototype.hasOwnProperty.call(res, STORAGE_KEY) ? res[STORAGE_KEY] : null;
              callback(Core.normalizeOperatingMode(raw));
            },
            () => {
              callback(CONFIG.operatingModes.defaultMode);
            }
          );
          return;
        }
      } catch (_err) {
        // Fall through to chrome.storage / localStorage fallback
      }
    }
    if (hasChromeStorage()) {
      try {
        chrome.storage.local.get([STORAGE_KEY], (res) => {
          const raw = res && Object.prototype.hasOwnProperty.call(res, STORAGE_KEY) ? res[STORAGE_KEY] : null;
          callback(Core.normalizeOperatingMode(raw));
        });
        return;
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    }
    try {
      callback(Core.normalizeOperatingMode(localStorage.getItem(STORAGE_KEY)));
    } catch (_err) {
      callback(CONFIG.operatingModes.defaultMode);
    }
  }

  function saveStoredMode(nextMode, callback) {
    const normalized = Core.normalizeOperatingMode(nextMode);
    if (hasBrowserStorage()) {
      try {
        const maybePromise = browser.storage.local.set({ [STORAGE_KEY]: normalized });
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(
            () => {
              if (typeof callback === "function") callback(normalized);
            },
            () => {
              if (typeof callback === "function") callback(normalized);
            }
          );
          return;
        }
      } catch (_err) {
        // Fall through to chrome.storage / localStorage fallback
      }
    }
    if (hasChromeStorage()) {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: normalized }, () => {
          if (typeof callback === "function") callback(normalized);
        });
        return;
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    }
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch (_err) {
      // Ignore restricted storage errors
    }
    if (typeof callback === "function") callback(normalized);
  }

  function renderModeCards() {
    const listEl = document.getElementById("bici-popup-modes-list");
    if (!listEl) return;

    listEl.innerHTML = CONFIG.operatingModes.options
      .map((opt) => {
        const selected = opt.id === activeMode;
        return `
          <button
            type="button"
            class="bici-popup-mode-card${selected ? " is-selected" : ""}"
            role="radio"
            aria-checked="${selected}"
            data-mode="${Core.escapeHtml(opt.id)}"
          >
            <span class="bici-popup-radio-dot" aria-hidden="true"></span>
            <span class="bici-popup-mode-body">
              <span class="bici-popup-mode-head">
                <span class="bici-popup-mode-title">${Core.escapeHtml(opt.title)}</span>
                <span class="bici-popup-mode-pill">${Core.escapeHtml(opt.badge)}</span>
              </span>
              <span class="bici-popup-mode-desc">${Core.escapeHtml(opt.description)}</span>
            </span>
          </button>`;
      })
      .join("");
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
        saveStoredMode(chosen, (saved) => {
          showSavedStatus(saved);
        });
      });
    }

    loadStoredMode((stored) => {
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
