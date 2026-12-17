/**
 * Bici Centro — MOVE Warp-Speed Pure Core Logic (`core.js`)
 *
 * Pure, stateless functions with zero DOM dependencies:
 *   - HTML attribute/text escaping (`escapeHtml`)
 *   - Currency & duration block formatting (`formatCurrency`, `formatSelectedDuration`, `formatTimedItemDurationBadge`)
 *   - Custom price sanitization, keystroke filtering, and range validation
 *   - 5-digit Walk-In ZIP & Internal Fleet Customer parsing, validation, and location-aware group ordering
 *   - Expiring cross-page token serialization (`createExpiringToken`, `isExpiringTokenFresh`)
 *   - Shared cross-browser operating-mode storage engine (`readStoredOperatingMode`, `writeStoredOperatingMode`, `subscribeOperatingModeChanges`)
 *   - Universal Customer / Fleet payment lock & $0 checkout banner state machine (`evaluatePaymentGate`)
 *
 * Runs identically inside Chrome's content-script runtime and standalone CLI unit tests (`jsc`).
 */

(function (root) {
  "use strict";

  const namespace = (root.BiciWarpSpeed = root.BiciWarpSpeed || {});

  const HTML_ESCAPE_MAP = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };

  const VALID_OPERATING_MODES = ["full", "safe", "off"];

  function normalizeOperatingMode(rawMode) {
    const cleaned = String(rawMode || "")
      .trim()
      .toLowerCase();
    return VALID_OPERATING_MODES.includes(cleaned) ? cleaned : "full";
  }

  /**
   * Resolves the active WebExtensions / localStorage backend (`browser.storage.local` Promise API ->
   * `chrome.storage.local` callback API -> `localStorage` fallback). When `envRoot` is explicitly
   * supplied (e.g., isolated CLI unit tests), inspects `envRoot` hermetically without global bleed.
   */
  function resolveOperatingModeBackend(envRoot) {
    const explicit = Boolean(envRoot);
    const browserApi = explicit
      ? envRoot.browser
      : (root && root.browser) || (typeof browser !== "undefined" ? browser : null);
    if (
      browserApi &&
      browserApi.storage &&
      browserApi.storage.local &&
      typeof browserApi.storage.local.get === "function"
    ) {
      return { kind: "browser", area: browserApi.storage.local, events: browserApi.storage };
    }
    const chromeApi = explicit
      ? envRoot.chrome
      : (root && root.chrome) || (typeof chrome !== "undefined" ? chrome : null);
    if (
      chromeApi &&
      chromeApi.storage &&
      chromeApi.storage.local &&
      typeof chromeApi.storage.local.get === "function"
    ) {
      return { kind: "chrome", area: chromeApi.storage.local, events: chromeApi.storage };
    }
    const ls = explicit
      ? envRoot.localStorage
      : (root && root.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
    return { kind: "local", area: ls, events: null };
  }

  function readStoredOperatingMode(storageKey, defaultMode, callback, envRoot) {
    const fallback = normalizeOperatingMode(defaultMode);
    const done = (raw) => {
      if (typeof callback === "function") {
        callback(raw === null || raw === undefined ? fallback : normalizeOperatingMode(raw));
      }
    };
    const backend = resolveOperatingModeBackend(envRoot);
    if (backend.kind === "browser") {
      try {
        const maybePromise = backend.area.get([storageKey]);
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(
            (res) => {
              const raw =
                res && Object.prototype.hasOwnProperty.call(res, storageKey) ? res[storageKey] : null;
              done(raw);
            },
            () => done(null)
          );
          return;
        }
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    } else if (backend.kind === "chrome") {
      try {
        backend.area.get([storageKey], (res) => {
          const raw =
            res && Object.prototype.hasOwnProperty.call(res, storageKey) ? res[storageKey] : null;
          done(raw);
        });
        return;
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    }
    try {
      const ls =
        backend.kind === "local"
          ? backend.area
          : envRoot
          ? envRoot.localStorage
          : (root && root.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
      done(ls && typeof ls.getItem === "function" ? ls.getItem(storageKey) : null);
    } catch (_err) {
      done(null);
    }
  }

  function writeStoredOperatingMode(storageKey, nextMode, callback, envRoot) {
    const normalized = normalizeOperatingMode(nextMode);
    const finish = () => {
      if (typeof callback === "function") callback(normalized);
    };
    const backend = resolveOperatingModeBackend(envRoot);
    if (backend.kind === "browser" && typeof backend.area.set === "function") {
      try {
        const maybePromise = backend.area.set({ [storageKey]: normalized });
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(finish, finish);
          return;
        }
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    } else if (backend.kind === "chrome" && typeof backend.area.set === "function") {
      try {
        backend.area.set({ [storageKey]: normalized }, finish);
        return;
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    }
    try {
      const ls =
        backend.kind === "local"
          ? backend.area
          : envRoot
          ? envRoot.localStorage
          : (root && root.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
      if (ls && typeof ls.setItem === "function") {
        ls.setItem(storageKey, normalized);
      }
    } catch (_err) {
      // Ignore restricted storage errors
    }
    finish();
  }

  function subscribeOperatingModeChanges(storageKey, onNewMode, envRoot) {
    if (typeof onNewMode !== "function") return;
    const explicit = Boolean(envRoot);
    const backend = resolveOperatingModeBackend(envRoot);
    const storageEvents =
      backend.events ||
      (explicit
        ? (envRoot.browser && envRoot.browser.storage) || (envRoot.chrome && envRoot.chrome.storage) || null
        : (root && root.browser && root.browser.storage) ||
          (typeof browser !== "undefined" && browser && browser.storage) ||
          (root && root.chrome && root.chrome.storage) ||
          (typeof chrome !== "undefined" && chrome && chrome.storage) ||
          null);
    if (
      storageEvents &&
      storageEvents.onChanged &&
      typeof storageEvents.onChanged.addListener === "function"
    ) {
      storageEvents.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes || !changes[storageKey]) return;
        onNewMode(normalizeOperatingMode(changes[storageKey].newValue));
      });
    }
    const eventTarget = explicit
      ? envRoot
      : typeof window !== "undefined"
      ? window
      : root;
    if (eventTarget && typeof eventTarget.addEventListener === "function") {
      eventTarget.addEventListener("storage", (ev) => {
        if (ev && ev.key === storageKey) {
          onNewMode(normalizeOperatingMode(ev.newValue));
        }
      });
    }
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
  }

  function formatCurrency(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return "$0";
    return "$" + num.toFixed(2).replace(/\.00$/, "");
  }

  function formatSelectedDuration(blocks, unitMinutes) {
    const totalMins = Math.max(1, parseInt(blocks, 10) || 1) * unitMinutes;
    if (totalMins < 60) return `${totalMins} Min`;
    const hours = totalMins / 60;
    return hours === 1 ? "1 Hour" : `${hours} Hours`;
  }

  function formatTimedItemDurationBadge(qty, unitMinutes, unitLabel) {
    const blocks = Math.max(0, parseInt(qty || 0, 10) || 0);
    const totalMins = blocks * unitMinutes;
    if (totalMins < 60) {
      return `× ${unitLabel} = ${totalMins} mins`;
    }
    const hrs = Math.floor(totalMins / 60);
    const rem = totalMins % 60;
    const hrLabel = hrs === 1 ? "1 hr" : `${hrs} hrs`;
    return rem === 0
      ? `× ${unitLabel} = ${hrLabel} (${totalMins} mins)`
      : `× ${unitLabel} = ${hrLabel} ${rem}m (${totalMins} mins)`;
  }

  function sanitizePriceInput(rawValue) {
    const raw = String(rawValue || "");
    let sanitized = raw.replace(/[^0-9.]/g, "");
    const firstDot = sanitized.indexOf(".");
    if (firstDot !== -1) {
      sanitized =
        sanitized.slice(0, firstDot) +
        "." +
        sanitized.slice(firstDot + 1).replace(/\./g, "").slice(0, 2);
    }
    return sanitized;
  }

  /**
   * Returns true if a keydown event on the custom price field should be allowed,
   * or false if `preventDefault()` should block it.
   */
  function isAllowedPriceKeystroke(currentValue, key, selectionStart, selectionEnd, modifiers) {
    const mods = modifiers || {};
    if (mods.metaKey || mods.ctrlKey || mods.altKey || !key || key.length > 1) {
      return true;
    }
    if (!/^[0-9.]$/.test(key)) {
      return false;
    }
    const val = String(currentValue || "");
    const start = typeof selectionStart === "number" ? selectionStart : val.length;
    const end = typeof selectionEnd === "number" ? selectionEnd : val.length;
    const nextVal = val.slice(0, start) + key + val.slice(end);
    if ((nextVal.match(/\./g) || []).length > 1) {
      return false;
    }
    const dotIdx = nextVal.indexOf(".");
    if (dotIdx !== -1 && nextVal.length - dotIdx - 1 > 2) {
      return false;
    }
    return true;
  }

  function parseValidCustomPrice(rawValue, maxDollars) {
    const limit = typeof maxDollars === "number" && maxDollars > 0 ? maxDollars : 25000;
    const cleaned = String(rawValue || "").replace(/[$,\s]/g, "");
    if (!cleaned || !/^\d*(?:\.\d{1,2})?$/.test(cleaned)) {
      return { valid: false, formatted: null, value: NaN };
    }
    const parsed = parseFloat(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > limit) {
      return { valid: false, formatted: null, value: NaN };
    }
    return {
      valid: true,
      formatted: parsed.toFixed(2),
      value: parsed
    };
  }

  function sanitizeNoteInput(rawNote, maxLength) {
    const cap = typeof maxLength === "number" && maxLength > 0 ? maxLength : 140;
    return String(rawNote || "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, cap);
  }

  /**
   * Validates and resolves a price-prompt submission:
   *   - Standard prompt items (`fixedSalePrice` unset): charges the entered amount, optionally attaching a
   *     sanitized description/note (`noteOptions = { rawNote, required, minLength, maxLength }`).
   *   - Fixed co-pay referral items (`fixedSalePrice > 0`, e.g., $50): requires the entered original tag value
   *     to be >= `fixedSalePrice`, charges `fixedSalePrice`, and builds a standardized line note
   *     (`Original Tag: $175.00 | Referral Subsidy: $125.00`).
   */
  function resolvePromptSubmission(rawValue, maxDollars, fixedSalePrice, noteOptions) {
    const hasFixedPrice =
      typeof fixedSalePrice === "number" && Number.isFinite(fixedSalePrice) && fixedSalePrice > 0;

    let cleanedNote = "";
    if (noteOptions && typeof noteOptions === "object") {
      cleanedNote = sanitizeNoteInput(noteOptions.rawNote, noteOptions.maxLength);
      if (noteOptions.required) {
        const minLen = typeof noteOptions.minLength === "number" && noteOptions.minLength > 0 ? noteOptions.minLength : 3;
        if (cleanedNote.length < minLen || !/[A-Za-z0-9]/.test(cleanedNote)) {
          return {
            valid: false,
            salePriceStr: null,
            noteStr: "",
            errorMessage: `Enter a short item description (at least ${minLen} characters) before adding to sale.`
          };
        }
      }
    }

    const parsed = parseValidCustomPrice(rawValue, maxDollars);
    if (!parsed.valid) {
      return {
        valid: false,
        salePriceStr: null,
        noteStr: "",
        errorMessage: hasFixedPrice
          ? `Enter a valid original tag price of at least ${formatCurrency(fixedSalePrice)}.`
          : "Enter a valid dollar amount greater than $0."
      };
    }
    if (!hasFixedPrice) {
      return {
        valid: true,
        salePriceStr: parsed.formatted,
        noteStr: cleanedNote,
        errorMessage: ""
      };
    }
    if (parsed.value + 0.0001 < fixedSalePrice) {
      const floorStr = formatCurrency(fixedSalePrice);
      return {
        valid: false,
        salePriceStr: null,
        noteStr: "",
        errorMessage: `Original tag price must be at least ${floorStr} (for bikes under ${floorStr}, use Youth or As-Is Bike).`
      };
    }
    const subsidy = Math.max(0, parsed.value - fixedSalePrice);
    return {
      valid: true,
      salePriceStr: fixedSalePrice.toFixed(2),
      noteStr: `Original Tag: $${parsed.formatted} | Referral Subsidy: $${subsidy.toFixed(2)}`,
      errorMessage: ""
    };
  }

  function parseValidZipCode(rawValue, zipLength, allowedZips) {
    const targetLen = zipLength || 5;
    const zip = String(rawValue || "")
      .trim()
      .replace(/[^0-9]/g, "");
    if (zip.length !== targetLen) {
      return { valid: false, zip: "" };
    }
    if (Array.isArray(allowedZips) && allowedZips.length > 0 && !allowedZips.includes(zip)) {
      return { valid: false, zip: "" };
    }
    return { valid: true, zip };
  }

  function getOrderedZipGroups(isNorthCounty, zipCaptureConfig) {
    if (!zipCaptureConfig) return [];
    return isNorthCounty
      ? [zipCaptureConfig.northCounty, zipCaptureConfig.southCounty]
      : [zipCaptureConfig.southCounty, zipCaptureConfig.northCounty];
  }

  /**
   * Returns the logical display sort rank for a Lightspeed discount `<option>` so Warp-Speed
   * replaces Lightspeed's raw ASCII sort (`10%`, `100%`, `25%`, `50%`, `75%`, `Exact Amount`, `Staff`)
   * with: `None / Clear All` (0) -> `Community Access 25%..100%` -> `Staff / Volunteer - 50%` ->
   * `10% off Promotion` -> `Exact Amount - Tax Discount` -> any unconfigured custom rule (500) ->
   * `Shop / Fleet Use - 100%` (900).
   */
  function getDiscountOptionSortRank(optValue, optText, rankById, rankByName) {
    const val = String(optValue === null || optValue === undefined ? "" : optValue).trim();
    const txt = String(optText || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    if (val === "" || val === "0" || txt === "none" || txt.startsWith("none / clear")) {
      return 0;
    }
    if (rankById && Object.prototype.hasOwnProperty.call(rankById, val)) {
      return rankById[val];
    }
    if (rankByName && Object.prototype.hasOwnProperty.call(rankByName, txt)) {
      return rankByName[txt];
    }
    return 500;
  }

  /**
   * Extracts a 5-digit Walk-In ZIP from Lightspeed's attached-customer header text
   * (matching both live `WALK-IN ZIP 93101 ANONYMOUS ZIP` without comma and `Walk-In, ZIP 93101`),
   * or returns `""` when a named or Fleet customer is attached.
   */
  function extractWalkInZipFromCustomerText(text) {
    const m = String(text || "").match(/\bWalk-In[,\s]+ZIP\s*(\d{5})\b/i);
    return m ? m[1] : "";
  }

  /**
   * Extracts an Internal Fleet name from Lightspeed's attached-customer header text
   * (e.g., `FLEET - EDUCATION INTERNAL FLEET`, `Fleet - CWA Trishaws`, `Fleet - Adams School`),
   * returning e.g. `"Education"`, `"CWA Trishaws"`, `"Adams School"`, or `""` when not a Fleet customer.
   * Acronym preservation is driven by `CONFIG.zipCapture.preservedAcronyms` (single source of truth).
   */
  function extractFleetNameFromCustomerText(text, preservedAcronyms) {
    const normalized = String(text || "").replace(/\s+/g, " ").trim();
    const m = normalized.match(
      /\bFleet\s*-\s*([A-Za-z0-9/&'. -]+?)(?=\s+(?:Internal\s+Fleet|Anonymous\s+ZIP|Attached|Remove|Edit|Change|View)\b|$)/i
    );
    if (m && m[1].trim()) {
      const rawName = m[1].trim();
      const acronyms = Array.isArray(preservedAcronyms) ? preservedAcronyms : [];
      // Convert ALL-CAPS Lightspeed header strings (e.g. "EDUCATION", "ADAMS SCHOOL") into clean title case while preserving acronyms
      if (rawName === rawName.toUpperCase() && rawName.length > 3) {
        return rawName
          .split(" ")
          .map((w) => {
            if (acronyms.includes(w)) return w;
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
          })
          .join(" ");
      }
      return rawName;
    }
    if (/\bInternal\s+Fleet\b/i.test(normalized)) {
      return "Internal Fleet";
    }
    return "";
  }

  /**
   * Returns the right-sidebar / Safe-Mode header Customer button label:
   *   - `"Customer / ZIP"` while no customer is attached
   *   - `"✓ ZIP 93101"` when an anonymous Walk-In ZIP customer is attached
   *   - `"✓ Fleet: Education"` when an Internal Program Fleet customer (`Fleet - *`) is attached
   *   - `"✓ Customer Set"` when a named customer profile is attached
   */
  function formatSidebarCustomerButtonLabel(customerMissing, attachedWalkInZip, attachedFleetName, idleLabel) {
    if (customerMissing) {
      return idleLabel || "Customer / ZIP";
    }
    const zip = String(attachedWalkInZip || "").trim();
    if (/^\d{5}$/.test(zip)) {
      return `✓ ZIP ${zip}`;
    }
    const fleet = String(attachedFleetName || "").trim();
    if (fleet) {
      return `✓ Fleet: ${fleet}`;
    }
    return "✓ Customer Set";
  }

  /**
   * Serializes a short-lived cross-page automation token with an explicit expiration timestamp
   * so an interrupted page load cannot fire unexpectedly later in the shift.
   */
  function createExpiringToken(nowMs, ttlMs) {
    return JSON.stringify({ expiresAt: Number(nowMs) + Number(ttlMs) });
  }

  function isExpiringTokenFresh(rawStoredValue, nowMs) {
    if (!rawStoredValue || typeof rawStoredValue !== "string") return false;
    try {
      const parsed = JSON.parse(rawStoredValue);
      return Boolean(
        parsed &&
          typeof parsed.expiresAt === "number" &&
          Number.isFinite(parsed.expiresAt) &&
          nowMs <= parsed.expiresAt
      );
    } catch (_err) {
      return false;
    }
  }

  /**
   * Extracts the final standalone `Total $X.XX` amount from a totals container string,
   * using a strict leading `\b` word boundary so `Subtotal $X.XX` is never matched.
   * Returns `{ found: boolean, total: number }`.
   */
  function extractTotalDollarsFromText(text) {
    const raw = String(text || "");
    const regex = /\bTotal\s*:?\s*\$([0-9,]+\.[0-9]{2})/gi;
    let match = null;
    let lastMatch = null;
    while ((match = regex.exec(raw)) !== null) {
      lastMatch = match;
    }
    if (!lastMatch) {
      return { found: false, total: 0 };
    }
    return {
      found: true,
      total: parseFloat(lastMatch[1].replace(/,/g, "")) || 0
    };
  }

  /**
   * Returns true if visible Payment-page text contains any positive (> epsilon)
   * standalone `Total`, `Balance`, or `Amount Due` dollar figure (ignoring `Subtotal`).
   */
  function hasPositivePaymentBalance(visibleText, zeroEpsilon) {
    const eps = typeof zeroEpsilon === "number" ? zeroEpsilon : 0.001;
    const raw = String(visibleText || "");
    const regex = /\b(?:Total|Balance|Amount Due)\s*:?\s*\$([0-9,]+\.[0-9]{2})/gi;
    let match = null;
    while ((match = regex.exec(raw)) !== null) {
      const val = parseFloat(match[1].replace(/,/g, "")) || 0;
      if (val > eps) {
        return true;
      }
    }
    return false;
  }

  /**
   * Universal Customer & Fleet Payment-Gate State Machine:
   *   Every register sale requires an attached Customer (Walk-In ZIP, Internal Fleet, or Named Customer).
   *   Governs:
   *     1. Whether all native payment buttons are locked (`lockPaymentButtons`) or whether `Card` / `Request payment`
   *        is specifically dimmed on a ready $0.00 balance (`lockCardOnZeroTotal`) so cashiers use `✓ Complete $0 Sale →`.
   *     2. Whether the right-sidebar `Customer / ZIP` button is disabled (`disableCustomerBtn`).
   *     3. Which right-sidebar action/alert state (`bannerMode`) displays above `Card`.
   */
  function evaluatePaymentGate(state) {
    const isCollapsed = Boolean(state.isCollapsed);
    const customerMissing = Boolean(state.customerMissing);
    const hasItems = Boolean(state.hasItems);
    const isFleetCustomer = Boolean(!customerMissing && state.isFleetCustomer);
    const hasOrphanedFleetDiscount = Boolean(
      state.hasOrphanedFleetDiscount && hasItems && !isFleetCustomer
    );
    const hasFleetIncompatibleItem = Boolean(state.hasFleetIncompatibleItem);
    const unpricedPromptItemName = String(state.unpricedPromptItemName || "").trim();
    const hasPendingCustomPrice = Boolean(state.hasPendingCustomPrice);
    const currentTotal = Number(state.currentTotal) || 0;
    const epsilon = typeof state.zeroEpsilon === "number" ? state.zeroEpsilon : 0.001;
    const isZeroTotal = currentTotal <= epsilon;

    if (isCollapsed) {
      return {
        lockPaymentButtons: false,
        lockCardOnZeroTotal: false,
        disableCustomerBtn: !customerMissing,
        bannerMode: "hidden",
        lockReason: "none"
      };
    }

    // 0. Fleet customer was removed from a Fleet-discounted cart: lock checkout while clearing 100% Fleet discount
    if (hasOrphanedFleetDiscount) {
      return {
        lockPaymentButtons: true,
        lockCardOnZeroTotal: false,
        disableCustomerBtn: !customerMissing,
        bannerMode: "clearingFleetDiscount",
        lockReason: "clearing_fleet_discount"
      };
    }

    // 1. Prompt-price SKU sitting in cart at a raw $0.00 unit price
    if (unpricedPromptItemName) {
      return {
        lockPaymentButtons: true,
        lockCardOnZeroTotal: false,
        disableCustomerBtn: !customerMissing,
        bannerMode: hasPendingCustomPrice ? "hidden" : "unpricedPromptItem",
        lockReason: "unpriced_item"
      };
    }

    // 2. Universal Customer Rule: no Customer / ZIP / Fleet attached yet
    if (customerMissing) {
      return {
        lockPaymentButtons: true,
        lockCardOnZeroTotal: false,
        disableCustomerBtn: false,
        bannerMode: "hidden",
        lockReason: "missing_customer"
      };
    }

    // 3. Internal Program Fleet Customer attached (`Fleet - Education`, `Fleet - CWA Trishaws`, `Fleet - <School>`)
    if (isFleetCustomer) {
      if (hasFleetIncompatibleItem) {
        return {
          lockPaymentButtons: true,
          lockCardOnZeroTotal: false,
          disableCustomerBtn: true,
          bannerMode: "fleetIncompatibleItemConflict",
          lockReason: "fleet_incompatible_mix"
        };
      }
      if (!hasItems) {
        return {
          lockPaymentButtons: true,
          lockCardOnZeroTotal: false,
          disableCustomerBtn: true,
          bannerMode: "fleetAwaitingItems",
          lockReason: "fleet_awaiting_items"
        };
      }
      if (!isZeroTotal) {
        return {
          lockPaymentButtons: true,
          lockCardOnZeroTotal: false,
          disableCustomerBtn: true,
          bannerMode: "fleetNeedsDiscount",
          lockReason: "fleet_needs_discount"
        };
      }
      return {
        lockPaymentButtons: false,
        lockCardOnZeroTotal: true,
        disableCustomerBtn: true,
        bannerMode: "fleetReadyZero",
        lockReason: "none"
      };
    }

    // 4. Standard Customer / Walk-In ZIP with 100%-discounted $0.00 cart (e.g., Community Access - 100% safety gear / stand time)
    if (hasItems && isZeroTotal) {
      return {
        lockPaymentButtons: false,
        lockCardOnZeroTotal: true,
        disableCustomerBtn: true,
        bannerMode: "customerReadyZero",
        lockReason: "none"
      };
    }

    // 5. Standard Customer / Walk-In ZIP (empty cart or paid balance > $0)
    return {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "hidden",
      lockReason: "none"
    };
  }

  namespace.Core = {
    normalizeOperatingMode,
    readStoredOperatingMode,
    writeStoredOperatingMode,
    subscribeOperatingModeChanges,
    escapeHtml,
    formatCurrency,
    formatSelectedDuration,
    formatTimedItemDurationBadge,
    sanitizePriceInput,
    isAllowedPriceKeystroke,
    resolvePromptSubmission,
    parseValidZipCode,
    getOrderedZipGroups,
    getDiscountOptionSortRank,
    extractWalkInZipFromCustomerText,
    extractFleetNameFromCustomerText,
    formatSidebarCustomerButtonLabel,
    createExpiringToken,
    isExpiringTokenFresh,
    extractTotalDollarsFromText,
    hasPositivePaymentBalance,
    evaluatePaymentGate
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
