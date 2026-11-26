/**
 * Bici Centro — MOVE Warp-Speed Pure Core Logic (`core.js`)
 *
 * Pure, stateless functions with zero DOM dependencies:
 *   - HTML attribute/text escaping (`escapeHtml`)
 *   - Currency & duration block formatting (`formatCurrency`, `formatSelectedDuration`, `formatTimedItemDurationBadge`)
 *   - Custom price sanitization, keystroke filtering, and range validation
 *   - 5-digit ZIP sanitization, validation, and location-aware group ordering
 *   - Expiring cross-page token serialization (`createExpiringToken`, `isExpiringTokenFresh`)
 *   - Payment lock & Fleet/Safety checkout banner state machine (`evaluatePaymentGate`)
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

  function sanitizeZipInput(rawValue, zipLength) {
    const targetLen = zipLength || 5;
    return String(rawValue || "")
      .replace(/[^0-9]/g, "")
      .slice(0, targetLen);
  }

  function parseValidZipCode(rawValue, zipLength) {
    const targetLen = zipLength || 5;
    const zip = String(rawValue || "")
      .trim()
      .replace(/[^0-9]/g, "");
    if (zip.length !== targetLen) {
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
   * Extracts a 5-digit Walk-In ZIP from Lightspeed's attached-customer header text
   * (matching both live `WALK-IN ZIP 93101 ANONYMOUS ZIP` without comma and `Walk-In, ZIP 93101`),
   * or returns `""` when a named customer is attached.
   */
  function extractWalkInZipFromCustomerText(text) {
    const m = String(text || "").match(/\bWalk-In[,\s]+ZIP\s*(\d{5})\b/i);
    return m ? m[1] : "";
  }

  /**
   * Returns the right-sidebar ZIP button label:
   *   - `"Select ZIP"` while no customer is attached
   *   - `"✓ ZIP 93101"` when an anonymous Walk-In ZIP customer is attached
   *   - `"✓ Customer Set"` when a named customer profile is attached
   */
  function formatSidebarZipButtonLabel(customerMissing, attachedWalkInZip) {
    if (customerMissing) return "Select ZIP";
    const zip = String(attachedWalkInZip || "").trim();
    if (/^\d{5}$/.test(zip)) {
      return `✓ ZIP ${zip}`;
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
   * Pure decision table governing:
   *   1. Whether native register payment buttons (`Card`, `Other payments`) must be locked until a Customer/ZIP is attached.
   *   2. Which checkout banner state (if any) should display for Tile 6 (`Free Safety Gear`) or Tile 7 (`Fleet Parts`).
   */
  function evaluatePaymentGate(state) {
    const isCollapsed = Boolean(state.isCollapsed);
    const customerMissing = Boolean(state.customerMissing);
    const itemCount = Number(state.itemCount) || 0;
    const hasFleetItem = Boolean(state.hasFleetItem);
    const hasSafetyItem = Boolean(state.hasSafetyItem);
    const currentTotal = Number(state.currentTotal) || 0;
    const epsilon = typeof state.zeroEpsilon === "number" ? state.zeroEpsilon : 0.001;
    const isZeroTotal = currentTotal <= epsilon;

    // Strictly internal $0.00 Fleet Parts checkouts (with no customer safety gear mixed in) do not require a customer ZIP.
    const isFleetOnlyZeroCheckout =
      itemCount > 0 && hasFleetItem && !hasSafetyItem && isZeroTotal;

    const lockPaymentButtons =
      !isCollapsed && customerMissing && !isFleetOnlyZeroCheckout;

    let bannerMode = "hidden";
    if (!isCollapsed) {
      if (hasFleetItem) {
        if (!isZeroTotal) {
          bannerMode = "fleetNeedsDiscount";
        } else if (hasSafetyItem && customerMissing) {
          bannerMode = "safetyNeedsZip";
        } else {
          bannerMode = "fleetReadyZero";
        }
      } else if (hasSafetyItem && isZeroTotal) {
        bannerMode = customerMissing ? "safetyNeedsZip" : "safetyReadyZero";
      }
    }

    return {
      lockPaymentButtons,
      bannerMode
    };
  }

  namespace.Core = {
    escapeHtml,
    formatCurrency,
    formatSelectedDuration,
    formatTimedItemDurationBadge,
    sanitizePriceInput,
    isAllowedPriceKeystroke,
    parseValidCustomPrice,
    sanitizeZipInput,
    parseValidZipCode,
    getOrderedZipGroups,
    extractWalkInZipFromCustomerText,
    formatSidebarZipButtonLabel,
    createExpiringToken,
    isExpiringTokenFresh,
    extractTotalDollarsFromText,
    hasPositivePaymentBalance,
    evaluatePaymentGate
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
