/**
 * Bici Centro — MOVE Warp-Speed Register UI Controller (`content.js`)
 *
 * Orchestrates the top-mounted 5-tile Warp-Speed Register panel, delegated UI events, FLIP transitions,
 * and the right-sidebar `Customer / ZIP` + dynamic $0/Fleet checkout stack (`Apply 100% Fleet ($0)` and
 * `✓ Complete $0 Sale →`), universal payment lock, and MutationObserver lifecycle.
 *
 * Architectural invariants:
 *   - Static shell (`.bici-qt-header`, `#bici-qt-toast`, `#bici-qt-body`) is mounted ONCE at the top of
 *     the main column (above Customer Search) so view transitions never wipe active status toasts or jump the 5 tiles.
 *   - All panel interactions use a single delegated event listener on `#bici-quick-tile-root`.
 *   - Every dynamic string interpolated into HTML passes through `Core.escapeHtml()`.
 *   - Host DOM mutations inside Warp-Speed's own containers are ignored by `MutationObserver`.
 */

(function (root) {
  "use strict";

  const namespace = root.BiciWarpSpeed;
  if (!namespace || !namespace.CONFIG || !namespace.Core || !namespace.Adapter) return;

  const { CONFIG, DERIVED, Core, Adapter } = namespace;
  if (document.getElementById(Adapter.PANEL_ROOT_ID)) return;
  if (document.documentElement && document.documentElement.dataset.biciControllerReady === "1") return;
  if (document.documentElement) {
    document.documentElement.dataset.biciControllerReady = "1";
  }

  const BACK_ICON_SVG =
    '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' +
    '<path d="M10 4L2 11l8 7v-4.2c5.6 0 9.5 1.9 12 6.2-1-6.4-4.5-11.2-12-11.8V4z" fill="currentColor" />' +
    "</svg>";
  const CHEVRON_UP_SVG =
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' +
    '<path d="M7 14.5l5-5 5 5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />' +
    "</svg>";
  const CHEVRON_DOWN_SVG =
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' +
    '<path d="M7 9.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />' +
    "</svg>";

  const TOOLTIP_VIEWPORT_MARGIN_PX = 8;
  const TOOLTIP_VERTICAL_OFFSET_PX = 8;
  const TOOLTIP_CARET_INSET_PX = 14;

  // UI Controller State
  let operatingMode = CONFIG.operatingModes.defaultMode;
  let activeMenu = null;
  let activePromptItem = null;
  let activeZipGatePrompt = false;
  let pendingCustomPrice = null;
  let pendingPriceTimerIds = [];
  let isCollapsed = Adapter.readCollapsedState();
  let durationMultipliers = {
    labor: CONFIG.durationBars.labor.defaultMultiplier,
    diy: CONFIG.durationBars.diy.defaultMultiplier
  };
  let autoDiscountInFlight = false;
  let autoClearDiscountInFlight = false;
  let zipAttachmentInFlight = false;
  let observerSyncPending = false;
  let pendingFlipOpen = null;
  let pendingFlipClose = null;
  let pendingHeightTransition = null;
  let activeHeightAnim = null;
  let activeTooltipAnchor = null;
  let currentPaymentLockMessage = CONFIG.messages.lockedPaymentPrompt;
  let currentLockShouldShakeZip = true;
  let toastTimerId = null;
  let zipShakeTimerId = null;
  let tooltipListenersInstalled = false;
  let paymentGateInstalled = false;
  let escapeListenerInstalled = false;

  function isSafeMode() {
    return operatingMode === "safe";
  }

  /**
   * Parses escaped template markup via `DOMParser` into an inert document, strips executable tags
   * and inline event/javascript attributes as defense-in-depth, and replaces `targetEl`'s children
   * without touching `innerHTML` (satisfying Mozilla AMO's `no-unsanitized` security linter).
   */
  function replaceWithTrustedHtml(targetEl, htmlStr) {
    if (!targetEl || typeof targetEl.replaceChildren !== "function") return;
    if (!htmlStr) {
      targetEl.replaceChildren();
      return;
    }
    const doc = new DOMParser().parseFromString(String(htmlStr), "text/html");
    doc.body.querySelectorAll("script, iframe, object, embed").forEach((el) => el.remove());
    doc.body.querySelectorAll("*").forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const nameLower = attr.name.toLowerCase();
        if (nameLower.startsWith("on") || /^\s*javascript:/i.test(attr.value || "")) {
          el.removeAttribute(attr.name);
        }
      });
    });
    const nodes = Array.from(doc.body.childNodes).map((node) => document.adoptNode(node));
    targetEl.replaceChildren(...nodes);
  }

  function setCollapsedState(nextCollapsed) {
    isCollapsed = Boolean(nextCollapsed);
    Adapter.writeCollapsedState(isCollapsed);
  }

  function resetDurationMultipliers() {
    durationMultipliers = {
      labor: CONFIG.durationBars.labor.defaultMultiplier,
      diy: CONFIG.durationBars.diy.defaultMultiplier
    };
  }

  function showHeaderToast(msg, durationMs) {
    const ttl = durationMs || CONFIG.limitsAndTiming.defaultToastMs;
    if (toastTimerId) {
      clearTimeout(toastTimerId);
      toastTimerId = null;
    }
    const toast = document.getElementById("bici-qt-toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.setAttribute("data-bici-tooltip", msg);
    toast.style.display = "inline-flex";
    toastTimerId = setTimeout(() => {
      toastTimerId = null;
      const currentToast = document.getElementById("bici-qt-toast");
      if (currentToast) {
        currentToast.style.display = "none";
        currentToast.removeAttribute("data-bici-tooltip");
      }
    }, ttl);
  }

  function tryApplyPendingPrice() {
    if (!pendingCustomPrice) return false;
    if (Date.now() > pendingCustomPrice.expiresAt) {
      clearPendingCustomPrice();
      return false;
    }
    const applied = Adapter.safeRun("applyPendingCustomPrice", () =>
      Adapter.applyPendingCustomPriceToEditRow(pendingCustomPrice)
    );
    if (applied) {
      clearPendingCustomPrice();
      setTimeout(
        () => Adapter.safeRun("postSaveSanitize", () => Adapter.sanitizeCartAndLineEditors(clearPendingCustomPrice)),
        CONFIG.limitsAndTiming.postSaveSanitizeDelayMs
      );
      return true;
    }
    return false;
  }

  function clearPendingCustomPrice() {
    pendingCustomPrice = null;
    if (pendingPriceTimerIds.length > 0) {
      pendingPriceTimerIds.forEach((id) => clearTimeout(id));
      pendingPriceTimerIds = [];
    }
  }

  function cancelActiveHeightAnim(bodyEl) {
    if (activeHeightAnim) {
      try {
        activeHeightAnim.cancel();
      } catch (_err) {
        // Ignore Web Animations cancel errors
      }
      activeHeightAnim = null;
    }
    if (bodyEl) {
      bodyEl.style.overflow = "";
    }
  }

  function captureBodyHeightForTransition(container) {
    if (!container) return;
    const bodyEl = container.querySelector("#bici-qt-body");
    if (!bodyEl) return;
    const h = bodyEl.getBoundingClientRect().height;
    cancelActiveHeightAnim(bodyEl);
    if (h > 0) {
      pendingHeightTransition = { fromHeight: h };
    }
  }

  function applyPendingFlipTransition(container) {
    const heightInfo = pendingHeightTransition;
    const openInfo = pendingFlipOpen;
    const closeInfo = pendingFlipClose;
    pendingHeightTransition = null;
    pendingFlipOpen = null;
    pendingFlipClose = null;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    if (heightInfo && typeof heightInfo.fromHeight === "number") {
      const bodyEl = container.querySelector("#bici-qt-body");
      if (bodyEl && typeof bodyEl.animate === "function") {
        cancelActiveHeightAnim(bodyEl);
        const toHeight = bodyEl.getBoundingClientRect().height;
        if (toHeight > 0 && Math.abs(toHeight - heightInfo.fromHeight) > 2) {
          bodyEl.style.overflow = "hidden";
          const anim = bodyEl.animate(
            [
              { height: `${heightInfo.fromHeight}px` },
              { height: `${toHeight}px` }
            ],
            {
              duration: CONFIG.limitsAndTiming.zipHeightAnimDurationMs,
              easing: "cubic-bezier(0.2, 0, 0, 1)"
            }
          );
          activeHeightAnim = anim;
          const clearOverflow = () => {
            if (activeHeightAnim === anim) {
              activeHeightAnim = null;
              bodyEl.style.overflow = "";
            }
          };
          anim.onfinish = clearOverflow;
          anim.oncancel = clearOverflow;
        }
        const innerPane = bodyEl.firstElementChild;
        if (innerPane && typeof innerPane.animate === "function") {
          innerPane.animate(
            [{ opacity: 0.72 }, { opacity: 1 }],
            { duration: CONFIG.limitsAndTiming.flipSiblingFadeMs, easing: "ease-out" }
          );
        }
      }
      return;
    }

    if (openInfo && openInfo.rect && openInfo.rect.width > 0) {
      const subpane = container.querySelector(".bici-qt-subpane");
      if (subpane && typeof subpane.animate === "function") {
        const lastRect = subpane.getBoundingClientRect();
        if (lastRect.width > 0 && lastRect.height > 0) {
          const dx = openInfo.rect.left - lastRect.left;
          const dy = openInfo.rect.top - lastRect.top;
          const sx = openInfo.rect.width / lastRect.width;
          const sy = openInfo.rect.height / lastRect.height;
          subpane.animate(
            [
              {
                transformOrigin: "top left",
                transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
                opacity: 0.75
              },
              {
                transformOrigin: "top left",
                transform: "translate(0px, 0px) scale(1, 1)",
                opacity: 1
              }
            ],
            {
              duration: CONFIG.limitsAndTiming.flipOpenDurationMs,
              easing: "cubic-bezier(0.2, 0, 0, 1)"
            }
          );
        }
      }
    } else if (closeInfo && closeInfo.rect && closeInfo.rect.width > 0) {
      const isPromptClose = Boolean(closeInfo.sku);
      const allTiles = Array.from(
        container.querySelectorAll(isPromptClose ? ".bici-qt-item-btn" : ".bici-qt-tile")
      );
      const targetTile = isPromptClose
        ? allTiles.find((el) => el.getAttribute("data-sku") === closeInfo.sku) || null
        : closeInfo.menu
        ? container.querySelector(`.bici-qt-tile[data-menu="${closeInfo.menu}"]`)
        : null;
      if (targetTile && typeof targetTile.animate === "function") {
        const tileRect = targetTile.getBoundingClientRect();
        if (tileRect.width > 0 && tileRect.height > 0) {
          const dx = closeInfo.rect.left - tileRect.left;
          const dy = closeInfo.rect.top - tileRect.top;
          const sx = closeInfo.rect.width / tileRect.width;
          const sy = closeInfo.rect.height / tileRect.height;
          targetTile.style.zIndex = "2";
          const anim = targetTile.animate(
            [
              {
                transformOrigin: "top left",
                transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
                opacity: 0.92
              },
              {
                transformOrigin: "top left",
                transform: "translate(0px, 0px) scale(1, 1)",
                opacity: 1
              }
            ],
            {
              duration: CONFIG.limitsAndTiming.flipCloseDurationMs,
              easing: "cubic-bezier(0.2, 0, 0, 1)"
            }
          );
          const clearZ = () => {
            targetTile.style.zIndex = "";
          };
          anim.onfinish = clearZ;
          anim.oncancel = clearZ;

          allTiles.forEach((tile) => {
            if (tile !== targetTile && typeof tile.animate === "function") {
              tile.animate(
                [{ opacity: 0.4 }, { opacity: 1 }],
                { duration: CONFIG.limitsAndTiming.flipSiblingFadeMs, easing: "ease-out" }
              );
            }
          });
        }
      }
    }
  }

  /**
   * Builds the inner HTML for `#bici-qt-body` based on current view state:
   * Collapsed -> Empty; Customer / ZIP -> Walk-In ZIP & Fleet Picker; Home -> 5 Tiles; Submenu -> Items or Price Prompt.
   */
  function buildPanelBodyHtml() {
    if (isCollapsed) return "";

    if (activeZipGatePrompt) {
      const zipGroups = Core.getOrderedZipGroups(
        Adapter.isNorthCountyActiveShop(),
        CONFIG.zipCapture
      );
      const outZip = CONFIG.zipCapture.outOfArea;
      const fleetSpec = CONFIG.zipCapture.fleetCustomers;

      const zipSectionsHtml = zipGroups
        .map((group) => {
          const buttonsHtml = group.items
            .map(
              (z) => `
              <button type="button" class="bici-zip-gate-btn" data-zip="${Core.escapeHtml(z.zip)}">
                <span class="bici-zip-gate-code">${Core.escapeHtml(z.zip)}</span>
              </button>`
            )
            .join("");

          return `
            <div class="bici-zip-gate-row">
              <div class="bici-zip-gate-group-title">${Core.escapeHtml(group.title)}</div>
              <div class="bici-zip-gate-grid">${buttonsHtml}</div>
            </div>`;
        })
        .join("");

      const fleetButtonsHtml = ((fleetSpec && fleetSpec.items) || [])
        .map(
          (fl) => `
            <button type="button" class="bici-zip-gate-btn bici-fleet-gate-btn" data-fleet-key="${Core.escapeHtml(
              fl.key
            )}" data-bici-tooltip="${Core.escapeHtml(fl.tooltip || fl.label)}">
              <span class="bici-zip-gate-code">${Core.escapeHtml(fl.label)}</span>
            </button>`
        )
        .join("");

      return `
        <div class="bici-qt-subpane bici-zip-gate-pane" id="bici-zip-gate-box">
          <div class="bici-qt-submenu-header">
            <div>
              <div class="bici-qt-submenu-title">${Core.escapeHtml(CONFIG.messages.customerPickerTitle)}</div>
              <div class="bici-zip-gate-hint">${Core.escapeHtml(CONFIG.messages.customerPickerHint)}</div>
            </div>
            <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" data-bici-tooltip="Back to Register" aria-label="Back to Register">
              ${BACK_ICON_SVG}
            </button>
          </div>
          ${zipSectionsHtml}
          <div class="bici-zip-bottom-split">
            <div class="bici-zip-gate-row">
              <div class="bici-zip-gate-group-title">${Core.escapeHtml(outZip.title || "Out of Area")}</div>
              <div class="bici-zip-visitor-wrap">
                <button type="button" class="bici-zip-gate-btn bici-zip-gate-btn-visitor" data-zip="${Core.escapeHtml(
                  outZip.zip
                )}" data-bici-tooltip="${Core.escapeHtml(outZip.tooltip || "Out of Area / Visitor")}">
                  <span class="bici-zip-gate-code">${Core.escapeHtml(outZip.zip)}</span>
                </button>
              </div>
            </div>
            <div class="bici-zip-gate-row">
              <div class="bici-zip-gate-group-title">${Core.escapeHtml(
                (fleetSpec && fleetSpec.title) || "Internal Program Fleets"
              )}</div>
              <div class="bici-fleet-gate-grid">${fleetButtonsHtml}</div>
            </div>
          </div>
        </div>
      `;
    }

    if (!activeMenu || !CONFIG.menus[activeMenu]) {
      const tilesHtml = CONFIG.menuOrder
        .map((menuKey) => {
          const menu = CONFIG.menus[menuKey];
          return `
          <button type="button" class="bici-qt-tile ${Core.escapeHtml(menu.theme)}" data-menu="${Core.escapeHtml(menuKey)}">
            <div class="bici-qt-tile-title">${Core.escapeHtml(menu.title)}</div>
          </button>`;
        })
        .join("");

      return `<div class="bici-qt-grid-home">${tilesHtml}</div>`;
    }

    const menu = CONFIG.menus[activeMenu];

    if (activePromptItem) {
      const hasFixedSalePrice =
        typeof activePromptItem.fixedSalePrice === "number" &&
        Number.isFinite(activePromptItem.fixedSalePrice) &&
        activePromptItem.fixedSalePrice > 0;
      const presetsList = Array.isArray(activePromptItem.presets) ? activePromptItem.presets : [];
      const hasPresets = presetsList.length > 0;
      const noteSpec = activePromptItem.notePrompt || null;
      const noteRequired = Boolean(noteSpec && noteSpec.required);

      const fixedLabel = hasFixedSalePrice ? Core.formatCurrency(activePromptItem.fixedSalePrice) : "";
      const promptHeading = hasFixedSalePrice
        ? `${activePromptItem.name} (${fixedLabel} Co-Pay) — Select or Enter Original Tag Price`
        : noteRequired
        ? `${activePromptItem.name} — Enter Item Description & Price`
        : noteSpec
        ? `${activePromptItem.name} — Enter Price & Optional Description`
        : hasPresets
        ? `${activePromptItem.name} — Enter or Select Price`
        : `${activePromptItem.name} — Enter Price`;
      const submitBtnLabel = hasFixedSalePrice ? `Ring at ${fixedLabel} ↵` : "Add to Sale ↵";
      const inputPlaceholder = hasFixedSalePrice ? "Original tag $" : "0.00";
      const defaultErrorText = hasFixedSalePrice
        ? `Enter a valid original tag price of at least ${fixedLabel}.`
        : noteRequired
        ? "Enter a short item description and a dollar amount greater than $0."
        : "Enter a valid dollar amount greater than $0.";

      const presetsHtml = presetsList
        .map(
          (amt) =>
            `<button type="button" class="bici-price-preset-btn" data-preset-price="${Core.escapeHtml(amt)}">$${Core.escapeHtml(amt)}</button>`
        )
        .join("");

      const priceFieldHtml = `
        <label class="bici-price-input-wrap" for="bici-qt-custom-price-input">
          <span class="bici-price-currency">$</span>
          <input type="text" inputmode="decimal" id="bici-qt-custom-price-input" placeholder="${Core.escapeHtml(inputPlaceholder)}" autocomplete="off" />
        </label>`;

      const noteMaxLen = noteSpec && noteSpec.maxLength ? Number(noteSpec.maxLength) || 140 : 140;
      const noteFieldHtml = noteSpec
        ? `<label class="bici-note-input-wrap${noteRequired ? " is-required" : ""}" for="bici-qt-custom-note-input">
             <input type="text" id="bici-qt-custom-note-input" maxlength="${Core.escapeHtml(noteMaxLen)}" placeholder="${Core.escapeHtml(
               noteSpec.placeholder || (noteRequired ? "Item description (required)" : "Description / note (optional)")
             )}" autocomplete="off" />
           </label>`
        : "";

      const orderedInputsHtml = noteRequired
        ? `${noteFieldHtml}${priceFieldHtml}`
        : `${priceFieldHtml}${noteFieldHtml}`;

      const backTitle = `Back to ${menu.title}`;
      return `
        <div class="bici-qt-subpane ${Core.escapeHtml(menu.theme)}">
          <div class="bici-qt-submenu-header">
            <div class="bici-qt-submenu-title">${Core.escapeHtml(promptHeading)}</div>
            <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" data-bici-tooltip="${Core.escapeHtml(backTitle)}" aria-label="${Core.escapeHtml(backTitle)}">
              ${BACK_ICON_SVG}
            </button>
          </div>
          <div class="bici-price-prompt-box">
            ${presetsHtml ? `<div class="bici-price-preset-row">${presetsHtml}</div>` : ""}
            <form class="bici-price-custom-row" id="bici-qt-price-form">
              ${orderedInputsHtml}
              <button type="submit" class="bici-price-submit-btn" id="bici-qt-price-submit-btn">${Core.escapeHtml(submitBtnLabel)}</button>
            </form>
            <div class="bici-price-error" id="bici-qt-price-error" style="display:none;">${Core.escapeHtml(defaultErrorText)}</div>
          </div>
        </div>
      `;
    }

    const renderItemButton = (item) => {
      let displayName = item.name;
      const hasFixedSalePrice =
        typeof item.fixedSalePrice === "number" &&
        Number.isFinite(item.fixedSalePrice) &&
        item.fixedSalePrice > 0;
      let displayPrice = hasFixedSalePrice
        ? `${Core.formatCurrency(item.fixedSalePrice)} Co-Pay`
        : item.promptPrice
        ? "$____"
        : Core.formatCurrency(item.unitPrice);

      if (item.timed) {
        const mult = durationMultipliers[activeMenu] || 1;
        const durLabel = Core.formatSelectedDuration(mult, item.timed.unitMinutes);
        displayName = `${item.timed.baseName} — ${durLabel} ${item.timed.rateSuffix}`;
        const totalAmt = item.unitPrice * mult;
        displayPrice =
          mult === 1
            ? Core.formatCurrency(totalAmt)
            : `${mult} × ${Core.formatCurrency(item.unitPrice)} = ${Core.formatCurrency(totalAmt)}`;
      }

      return `
        <button type="button" class="bici-qt-item-btn${item.isFallbackItem ? " bici-qt-item-fallback" : ""}" data-sku="${Core.escapeHtml(item.systemId)}" data-timed="${item.timed ? "1" : "0"}" data-prompt="${item.promptPrice ? "1" : "0"}">
          <div class="bici-qt-item-name">${Core.escapeHtml(displayName)}</div>
          <div class="bici-qt-item-meta">
            <span class="bici-qt-price${item.promptPrice ? " bici-qt-price-prompt" : ""}">${Core.escapeHtml(displayPrice)}</span>
          </div>
        </button>
      `;
    };

    const timedItems = menu.items.filter((it) => Boolean(it.timed));
    const untimedItems = menu.items.filter((it) => !it.timed);

    const barSpec = CONFIG.durationBars[activeMenu];
    const currentMult = durationMultipliers[activeMenu] || 1;
    const durationBarHtml = barSpec
      ? `<div class="bici-bench-duration-bar" role="radiogroup" aria-label="Duration">${barSpec.options
          .map(([mult, label]) => {
            const isSelected = currentMult === mult;
            return `<button type="button" class="bici-bench-dur-btn ${isSelected ? "active" : ""}" data-target="${Core.escapeHtml(activeMenu)}" data-mult="${Core.escapeHtml(mult)}" aria-pressed="${isSelected}">${Core.escapeHtml(label)}</button>`;
          })
          .join("")}</div>`
      : "";

    const timedGroupHtml =
      timedItems.length > 0
        ? `<div class="bici-duration-group-box">${durationBarHtml}<div class="bici-qt-grid-items">${timedItems
            .map(renderItemButton)
            .join("")}</div></div>`
        : "";

    const untimedGroupHtml =
      untimedItems.length > 0
        ? `<div class="bici-qt-grid-items">${untimedItems.map(renderItemButton).join("")}</div>`
        : "";

    return `
      <div class="bici-qt-subpane ${Core.escapeHtml(menu.theme)}">
        <div class="bici-qt-submenu-header">
          <div class="bici-qt-submenu-title">${Core.escapeHtml(menu.title)}</div>
          <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" data-bici-tooltip="Back to Tile Home" aria-label="Back to Tile Home">
            ${BACK_ICON_SVG}
          </button>
        </div>
        ${timedGroupHtml}
        ${untimedGroupHtml}
      </div>
    `;
  }

  function renderPanel(container) {
    if (!container) return;
    hideCustomTooltip();
    container.classList.toggle("bici-collapsed", isCollapsed);

    const headerBar = container.querySelector(".bici-qt-header");
    const subtitleEl = container.querySelector("#bici-qt-collapsed-subtitle");
    const safePillEl = container.querySelector("#bici-qt-safe-mode-pill");
    const safeZipBtn = container.querySelector("#bici-qt-safe-zip-btn");
    const toggleBtn = container.querySelector("#bici-qt-toggle-collapse");
    const bodyEl = container.querySelector("#bici-qt-body");

    if (headerBar) {
      if (isCollapsed) {
        headerBar.setAttribute("data-bici-tooltip", "Click anywhere on this bar to expand the MOVE Warp-Speed Panel");
      } else {
        headerBar.removeAttribute("data-bici-tooltip");
      }
    }
    if (subtitleEl) {
      subtitleEl.style.display = isCollapsed ? "block" : "none";
    }
    if (safePillEl) {
      safePillEl.style.display = isSafeMode() ? "inline-flex" : "none";
    }
    if (safeZipBtn) {
      safeZipBtn.style.display = isSafeMode() && !isCollapsed ? "inline-flex" : "none";
      safeZipBtn.classList.toggle("is-active", Boolean(isSafeMode() && activeZipGatePrompt));
    }
    if (toggleBtn) {
      const collapseTooltip = isCollapsed
        ? "Expand MOVE Warp-Speed Panel"
        : "Collapse MOVE Warp-Speed Panel (Show Standard Lightspeed View)";
      toggleBtn.classList.toggle("is-collapsed", isCollapsed);
      toggleBtn.setAttribute("data-bici-tooltip", collapseTooltip);
      toggleBtn.setAttribute("aria-label", collapseTooltip);
      replaceWithTrustedHtml(toggleBtn, isCollapsed ? CHEVRON_DOWN_SVG : CHEVRON_UP_SVG);
    }

    if (bodyEl) {
      replaceWithTrustedHtml(bodyEl, buildPanelBodyHtml());
    }

    syncAllRegisterEnhancements();
    applyPendingFlipTransition(container);

    const focusInput =
      activePromptItem && activePromptItem.notePrompt && activePromptItem.notePrompt.required
        ? container.querySelector("#bici-qt-custom-note-input") ||
          container.querySelector("#bici-qt-custom-price-input")
        : container.querySelector("#bici-qt-custom-price-input");
    if (focusInput) {
      requestAnimationFrame(() => focusInput.focus());
    }
  }

  function closeActivePromptToSubmenu(container) {
    const subpane = container.querySelector(".bici-qt-subpane");
    pendingFlipClose =
      subpane && activePromptItem
        ? { sku: activePromptItem.systemId, rect: subpane.getBoundingClientRect() }
        : null;
    pendingFlipOpen = null;
    activePromptItem = null;
    renderPanel(container);
  }

  function closeActiveSubmenuToHome(container) {
    const subpane = container.querySelector(".bici-qt-subpane");
    pendingFlipClose = subpane
      ? { menu: activeMenu, rect: subpane.getBoundingClientRect() }
      : null;
    pendingFlipOpen = null;
    activeMenu = null;
    renderPanel(container);
  }

  function openCustomerPaneFromSidebar() {
    if (zipAttachmentInFlight) return false;
    const zipBtn = document.getElementById(Adapter.SIDEBAR_ZIP_BTN_ID);
    if (zipBtn && zipBtn.disabled) return false;
    const panel = document.getElementById(Adapter.PANEL_ROOT_ID);
    if (!panel) return false;
    captureBodyHeightForTransition(panel);
    activePromptItem = null;
    activeZipGatePrompt = true;
    setCollapsedState(false);
    pendingFlipOpen = null;
    pendingFlipClose = null;
    renderPanel(panel);
    if (typeof panel.scrollIntoView === "function") {
      panel.scrollIntoView({ behavior: "auto", block: "nearest" });
    }
    return true;
  }

  function handleQuickCustomerSubmission(container, rawSelection) {
    if (zipAttachmentInFlight) return false;
    let payload = null;
    if (rawSelection && rawSelection.zip) {
      const parsed = Core.parseValidZipCode(
        rawSelection.zip,
        CONFIG.limitsAndTiming.zipCodeLength,
        DERIVED.allowedWalkInZips
      );
      if (!parsed.valid) return false;
      payload = { zip: parsed.zip };
    } else if (rawSelection && rawSelection.fleetKey) {
      if (!DERIVED.fleetByKey || !DERIVED.fleetByKey[rawSelection.fleetKey]) return false;
      payload = { fleetKey: rawSelection.fleetKey };
    } else {
      return false;
    }

    zipAttachmentInFlight = true;
    setTimeout(() => {
      zipAttachmentInFlight = false;
    }, CONFIG.limitsAndTiming.discountInFlightResetMs);

    const bodyEl = container.querySelector("#bici-qt-body");
    const prevHeight = bodyEl ? bodyEl.getBoundingClientRect().height : 0;
    cancelActiveHeightAnim(bodyEl);
    if (prevHeight > 0) {
      pendingHeightTransition = { fromHeight: prevHeight };
    }

    activeZipGatePrompt = false;
    activePromptItem = null;
    activeMenu = null;
    pendingFlipOpen = null;
    pendingFlipClose = null;
    renderPanel(container);

    const submitAttach = () => {
      cancelActiveHeightAnim(container.querySelector("#bici-qt-body"));
      const res = Adapter.attachQuickCustomer(payload, isSafeMode());
      zipAttachmentInFlight = false;
      if (!res.ok) {
        showHeaderToast(CONFIG.messages.alreadyAttachedCustomerError);
      }
    };

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const willAnimateHeight =
      !prefersReducedMotion &&
      prevHeight > 0 &&
      bodyEl &&
      typeof bodyEl.animate === "function";

    if (willAnimateHeight) {
      setTimeout(submitAttach, CONFIG.limitsAndTiming.zipCloseBeforeSubmitMs);
    } else {
      submitAttach();
    }
    return true;
  }

  function handleCustomPriceSubmission(container, rawValue) {
    if (!activePromptItem) return false;
    const noteInp = container.querySelector("#bici-qt-custom-note-input");
    const noteSpec = activePromptItem.notePrompt || null;
    const noteOptions = noteSpec
      ? {
          rawNote: noteInp ? noteInp.value : "",
          required: Boolean(noteSpec.required),
          minLength: noteSpec.minLength,
          maxLength: noteSpec.maxLength
        }
      : undefined;

    const resolved = Core.resolvePromptSubmission(
      rawValue,
      CONFIG.limitsAndTiming.maxCustomPriceDollars,
      activePromptItem.fixedSalePrice,
      noteOptions
    );
    if (!resolved.valid) {
      const errEl = container.querySelector("#bici-qt-price-error");
      if (errEl) {
        errEl.textContent = resolved.errorMessage;
        errEl.style.display = "block";
      }
      const priceInp = container.querySelector("#bici-qt-custom-price-input");
      if (noteSpec && noteSpec.required && noteInp && (noteInp.value || "").trim().length < (noteSpec.minLength || 3)) {
        noteInp.focus();
      } else if (priceInp) {
        priceInp.focus();
      }
      return false;
    }

    const chosen = activePromptItem;
    clearPendingCustomPrice();
    pendingCustomPrice = {
      systemId: chosen.systemId,
      priceStr: resolved.salePriceStr,
      noteStr: resolved.noteStr,
      expiresAt: Date.now() + CONFIG.limitsAndTiming.customPriceExpiryMs
    };
    closeActivePromptToSubmenu(container);
    const added = Adapter.addSkuToRegister(chosen.systemId, 1, true);
    if (!added) {
      clearPendingCustomPrice();
      showHeaderToast(CONFIG.messages.missingItemInputError);
      return false;
    }

    pendingPriceTimerIds = CONFIG.limitsAndTiming.customPriceRetryDelaysMs.map((ms) =>
      setTimeout(tryApplyPendingPrice, ms)
    );
    return true;
  }

  /**
   * Synchronizes the Fleet / $0-Sale / Conflict banner, the right-sidebar `Customer / ZIP` button,
   * and the `.bici-payment-locked` guard on native `Card` / `Other payments` controls.
   */
  function syncBannerAndPaymentGate() {
    const customerMissing = Adapter.isCustomerMissingFromSale();
    const custInfo = customerMissing ? { zip: "", fleetName: "" } : Adapter.getAttachedCustomerInfo();
    const isFleetCustomer = Boolean(!customerMissing && custInfo.fleetName);
    Adapter.syncAttachedFleetSessionFlag(isFleetCustomer);

    const cart = Adapter.getCartSummary();
    if (!cart.hasItems && Adapter.isFleetDiscountMarkedActive()) {
      Adapter.clearFleetDiscountActiveFlag();
    }

    const hasOrphanedFleetDiscount = Boolean(
      cart.hasItems && !isFleetCustomer && Adapter.isFleetDiscountMarkedActive()
    );
    const hasPendingCustomPrice = Boolean(
      pendingCustomPrice && Date.now() <= pendingCustomPrice.expiresAt
    );

    const gate = Core.evaluatePaymentGate({
      isCollapsed,
      customerMissing,
      hasItems: cart.hasItems,
      isFleetCustomer,
      hasOrphanedFleetDiscount,
      hasFleetIncompatibleItem: cart.hasFleetIncompatibleItem,
      unpricedPromptItemName: cart.unpricedPromptItemName,
      hasPendingCustomPrice,
      currentTotal: cart.currentTotal,
      zeroEpsilon: CONFIG.limitsAndTiming.zeroDollarEpsilon
    });

    if (hasOrphanedFleetDiscount && !isCollapsed && !autoClearDiscountInFlight) {
      autoClearDiscountInFlight = true;
      Adapter.clearFleetDiscountInBackground().finally(() => {
        setTimeout(() => {
          autoClearDiscountInFlight = false;
          syncAllRegisterEnhancements();
        }, 120);
      });
    }

    // Auto-close picker pane once a customer/ZIP/Fleet is attached
    if (activeZipGatePrompt && gate.disableCustomerBtn) {
      activeZipGatePrompt = false;
      const panel = document.getElementById(Adapter.PANEL_ROOT_ID);
      if (panel) {
        captureBodyHeightForTransition(panel);
        renderPanel(panel);
        return;
      }
    }

    if (gate.lockReason === "clearing_fleet_discount") {
      currentPaymentLockMessage = CONFIG.messages.clearingFleetDiscountPrompt;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "unpriced_item") {
      currentPaymentLockMessage = `Enter a price greater than $0 on ${cart.unpricedPromptItemName} before payment.`;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "fleet_incompatible_mix") {
      currentPaymentLockMessage = CONFIG.messages.fleetIncompatibleMixPrompt;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "fleet_awaiting_items") {
      currentPaymentLockMessage = CONFIG.messages.fleetAwaitingItemsPrompt;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "fleet_needs_discount") {
      currentPaymentLockMessage = CONFIG.messages.fleetNeedsDiscountPrompt;
      currentLockShouldShakeZip = false;
    } else {
      currentPaymentLockMessage = CONFIG.messages.lockedPaymentPrompt;
      currentLockShouldShakeZip = true;
    }

    // Inject & Sync Right-Sidebar Control Stack (`Customer / ZIP` + Dynamic $0/Fleet Actions + Payment Lock)
    const paymentBtns = Adapter.findRegisterPaymentElements();
    let wrap = document.getElementById(Adapter.SIDEBAR_ZIP_WRAP_ID);

    if (paymentBtns.length > 0) {
      const firstPayBtn = paymentBtns[0];
      const insertAnchor = firstPayBtn.closest("[data-react-root]") || firstPayBtn;
      const sidebarParent = insertAnchor ? insertAnchor.parentElement : null;

      if (sidebarParent) {
        if (!wrap) {
          wrap = document.createElement("div");
          wrap.id = Adapter.SIDEBAR_ZIP_WRAP_ID;
          wrap.className = "bici-sidebar-zip-wrap";

          const zipAnchor = document.createElement("div");
          zipAnchor.id = "bici-sidebar-zip-btn-anchor";
          const zipBtn = document.createElement("button");
          zipBtn.type = "button";
          zipBtn.id = Adapter.SIDEBAR_ZIP_BTN_ID;
          zipBtn.className = "bici-sidebar-zip-btn";
          zipBtn.textContent = CONFIG.messages.customerButtonLabel;
          zipBtn.addEventListener("click", () => {
            if (zipBtn.disabled || !Adapter.isCustomerMissingFromSale()) return;
            openCustomerPaneFromSidebar();
          });
          zipAnchor.appendChild(zipBtn);

          const actionSlot = document.createElement("div");
          actionSlot.id = "bici-sidebar-action-slot";
          actionSlot.className = "bici-sidebar-action-slot";
          actionSlot.style.display = "none";

          const statusBox = document.createElement("div");
          statusBox.id = "bici-sidebar-status-box";
          statusBox.className = "bici-sidebar-alert";
          statusBox.style.display = "none";

          const zeroBtn = document.createElement("button");
          zeroBtn.type = "button";
          zeroBtn.id = "bici-bench-zero-btn";
          zeroBtn.className = "bici-sidebar-action-btn bici-sidebar-btn-fleet-zero";
          zeroBtn.style.display = "none";
          zeroBtn.textContent = CONFIG.messages.applyFleetDiscountLabel;
          zeroBtn.setAttribute("data-bici-tooltip", CONFIG.messages.applyFleetDiscountTooltip);
          zeroBtn.addEventListener("click", () => {
            if (autoDiscountInFlight || zeroBtn.disabled) return;
            autoDiscountInFlight = true;
            zeroBtn.disabled = true;
            zeroBtn.textContent = CONFIG.messages.applyingFleetDiscountLabel;
            Adapter.applyFleetDiscountInBackground();
            setTimeout(() => {
              autoDiscountInFlight = false;
              zeroBtn.disabled = false;
              zeroBtn.textContent = CONFIG.messages.applyFleetDiscountLabel;
            }, CONFIG.limitsAndTiming.discountInFlightResetMs);
          });

          const finishAnchor = document.createElement("div");
          finishAnchor.id = "bici-sidebar-finish-btn-anchor";
          finishAnchor.style.display = "none";
          const finishBtn = document.createElement("button");
          finishBtn.type = "button";
          finishBtn.id = "bici-bench-finish-btn";
          finishBtn.className = "bici-sidebar-action-btn bici-sidebar-btn-complete-zero";
          finishBtn.textContent = CONFIG.messages.completeZeroSaleLabel;
          finishBtn.addEventListener("click", () => {
            if (finishBtn.disabled) return;
            Adapter.navigateToCompleteZeroDollarSale();
          });
          finishAnchor.addEventListener("click", () => {
            if (finishBtn.disabled) {
              showHeaderToast(CONFIG.messages.fleetAwaitingItemsPrompt);
            }
          });
          finishAnchor.appendChild(finishBtn);

          actionSlot.appendChild(statusBox);
          actionSlot.appendChild(zeroBtn);
          actionSlot.appendChild(finishAnchor);
          wrap.appendChild(zipAnchor);
          wrap.appendChild(actionSlot);
        }
        if (!wrap.isConnected || wrap.nextElementSibling !== insertAnchor) {
          sidebarParent.insertBefore(wrap, insertAnchor);
        }
      }
    }

    if (wrap) {
      const desiredWrapDisplay = isCollapsed ? "none" : "block";
      if (wrap.style.display !== desiredWrapDisplay) wrap.style.display = desiredWrapDisplay;
      const zipAnchor = wrap.querySelector("#bici-sidebar-zip-btn-anchor");
      const zipBtn = wrap.querySelector(`#${Adapter.SIDEBAR_ZIP_BTN_ID}`);
      if (zipBtn) {
        const nextBtnLabel = Core.formatSidebarCustomerButtonLabel(
          customerMissing,
          custInfo.zip,
          custInfo.fleetName,
          CONFIG.messages.customerButtonLabel
        );
        if (zipBtn.textContent !== nextBtnLabel) zipBtn.textContent = nextBtnLabel;
        zipBtn.disabled = gate.disableCustomerBtn;
        zipBtn.classList.toggle("is-active", Boolean(!gate.disableCustomerBtn && activeZipGatePrompt));
        zipBtn.removeAttribute("title");
        const zipTooltip = !customerMissing
          ? custInfo.zip
            ? `ZIP ${custInfo.zip} attached to sale.`
            : custInfo.fleetName
            ? `Internal Fleet (${custInfo.fleetName}) attached to sale.`
            : CONFIG.messages.customerAttachedTooltip
          : CONFIG.messages.selectCustomerUnsetTooltip;
        zipBtn.setAttribute("data-bici-tooltip", zipTooltip);
        if (zipAnchor) {
          if (gate.disableCustomerBtn) {
            zipAnchor.setAttribute("data-bici-tooltip", zipTooltip);
          } else {
            zipAnchor.removeAttribute("data-bici-tooltip");
          }
        }
      }

      const actionSlot = wrap.querySelector("#bici-sidebar-action-slot");
      const statusBox = wrap.querySelector("#bici-sidebar-status-box");
      const zeroBtn = wrap.querySelector("#bici-bench-zero-btn");
      const finishAnchor = wrap.querySelector("#bici-sidebar-finish-btn-anchor");
      const finishBtn = wrap.querySelector("#bici-bench-finish-btn");

      if (actionSlot && statusBox && zeroBtn && finishAnchor && finishBtn) {
        if (gate.bannerMode === "hidden" || isCollapsed) {
          if (actionSlot.style.display !== "none") actionSlot.style.display = "none";
        } else {
          if (actionSlot.style.display !== "flex") actionSlot.style.display = "flex";

          if (gate.bannerMode === "clearingFleetDiscount") {
            statusBox.classList.remove("is-conflict");
            delete statusBox.dataset.biciAlertSig;
            const nextText = CONFIG.messages.clearingFleetStatusText;
            if (statusBox.textContent !== nextText) statusBox.textContent = nextText;
            statusBox.style.display = "block";
            zeroBtn.style.display = "none";
            finishAnchor.style.display = "none";
          } else if (gate.bannerMode === "unpricedPromptItem") {
            statusBox.classList.add("is-conflict");
            const nextHtml = `⛔ <strong>Price Required:</strong> Click <strong>${Core.escapeHtml(
              cart.unpricedPromptItemName
            )}</strong> in cart to enter a price.`;
            if (statusBox.dataset.biciAlertSig !== nextHtml) {
              statusBox.dataset.biciAlertSig = nextHtml;
              replaceWithTrustedHtml(statusBox, nextHtml);
            }
            statusBox.style.display = "block";
            zeroBtn.style.display = "none";
            finishAnchor.style.display = "none";
          } else if (gate.bannerMode === "fleetIncompatibleItemConflict") {
            statusBox.classList.add("is-conflict");
            const nextHtml = CONFIG.messages.fleetConflictAlertHtml;
            if (statusBox.dataset.biciAlertSig !== nextHtml) {
              statusBox.dataset.biciAlertSig = nextHtml;
              replaceWithTrustedHtml(statusBox, nextHtml);
            }
            statusBox.style.display = "block";
            zeroBtn.style.display = "none";
            finishAnchor.style.display = "none";
          } else if (gate.bannerMode === "fleetAwaitingItems") {
            statusBox.style.display = "none";
            zeroBtn.style.display = "none";
            finishBtn.disabled = true;
            finishBtn.removeAttribute("data-bici-tooltip");
            finishAnchor.setAttribute("data-bici-tooltip", CONFIG.messages.fleetAwaitingItemsPrompt);
            finishAnchor.style.display = "block";
          } else if (gate.bannerMode === "fleetNeedsDiscount") {
            statusBox.style.display = "none";
            if (!autoDiscountInFlight) {
              zeroBtn.disabled = false;
              zeroBtn.textContent = CONFIG.messages.applyFleetDiscountLabel;
            }
            zeroBtn.style.display = "flex";
            finishAnchor.style.display = "none";
          } else if (gate.bannerMode === "fleetReadyZero" || gate.bannerMode === "customerReadyZero") {
            statusBox.style.display = "none";
            zeroBtn.style.display = "none";
            const finishTip =
              gate.bannerMode === "fleetReadyZero"
                ? "Finish $0.00 Internal Fleet ticket without using the Card reader."
                : "Finish $0.00 sale without using the Card reader.";
            finishAnchor.removeAttribute("data-bici-tooltip");
            finishBtn.setAttribute("data-bici-tooltip", finishTip);
            finishBtn.disabled = false;
            finishAnchor.style.display = "block";
          }
        }
      }
    }

    paymentBtns.forEach((btn) => {
      const btnText = (btn.textContent || btn.value || "").replace(/\s+/g, " ").trim().toLowerCase();
      const isNativeRequestPayment = /^request payment$/i.test(btnText);
      const isOtherPay = Adapter.isOtherPaymentsElement(btn);
      const shouldLockBtn = gate.lockPaymentButtons || (gate.lockCardOnZeroTotal && !isOtherPay);
      const lockTooltip = gate.lockPaymentButtons
        ? currentPaymentLockMessage
        : CONFIG.messages.zeroTotalCardPrompt;

      if (shouldLockBtn) {
        btn.classList.add("bici-payment-locked");
        btn.dataset.biciLocked = "1";
        btn.setAttribute("aria-disabled", "true");
        btn.removeAttribute("title");
        if (!isNativeRequestPayment) {
          btn.setAttribute("data-bici-tooltip", lockTooltip);
        }
      } else {
        btn.classList.remove("bici-payment-locked");
        delete btn.dataset.biciLocked;
        btn.removeAttribute("aria-disabled");
        btn.removeAttribute("data-bici-tooltip");
      }
    });
  }

  function syncSafeModeHeaderCustomerButton() {
    const safeZipBtn = document.getElementById("bici-qt-safe-zip-btn");
    if (!safeZipBtn) return;
    const customerMissing = Adapter.isCustomerMissingFromSale();
    const custInfo = customerMissing ? { zip: "", fleetName: "" } : Adapter.getAttachedCustomerInfo();
    const label = Core.formatSidebarCustomerButtonLabel(
      customerMissing,
      custInfo.zip,
      custInfo.fleetName,
      CONFIG.messages.customerButtonLabel
    );
    if (safeZipBtn.textContent !== label) {
      safeZipBtn.textContent = label;
    }
    safeZipBtn.classList.toggle("is-attached", !customerMissing);
  }

  function syncAllRegisterEnhancements() {
    Adapter.safeRun("repairAjaxForms", () => Adapter.repairAjaxFormActions());
    if (isSafeMode()) {
      Adapter.safeRun("safeModeHeaderCustomer", () => syncSafeModeHeaderCustomerButton());
      return;
    }
    Adapter.safeRun("legacyButtons", () => Adapter.syncLegacyButtonsVisibility(isCollapsed));
    Adapter.safeRun("sanitizeCart", () => Adapter.sanitizeCartAndLineEditors(clearPendingCustomPrice));
    Adapter.safeRun("bannerAndPaymentGate", () => syncBannerAndPaymentGate());
    Adapter.safeRun("taxDiscounts", () => Adapter.filterLocationSpecificTaxDiscounts(isCollapsed));
  }

  function ensureCustomTooltipElement() {
    let tip = document.getElementById(Adapter.CUSTOM_TOOLTIP_ID);
    if (!tip && document.body) {
      tip = document.createElement("div");
      tip.id = Adapter.CUSTOM_TOOLTIP_ID;
      tip.className = "bici-ls-tooltip";
      tip.setAttribute("role", "tooltip");
      const caret = document.createElement("div");
      caret.className = "bici-ls-tooltip-caret";
      caret.id = "bici-custom-tooltip-caret";
      const textSpan = document.createElement("span");
      textSpan.id = "bici-custom-tooltip-text";
      tip.appendChild(caret);
      tip.appendChild(textSpan);
      document.body.appendChild(tip);
    }
    return tip;
  }

  function showCustomTooltipForElement(anchorEl) {
    if (!anchorEl || !anchorEl.isConnected) return;
    const msg = anchorEl.getAttribute("data-bici-tooltip");
    if (!msg) {
      hideCustomTooltip();
      return;
    }
    const tip = ensureCustomTooltipElement();
    if (!tip) return;
    if (
      activeTooltipAnchor === anchorEl &&
      tip.classList.contains("is-visible") &&
      tip.dataset.lastMsg === msg
    ) {
      return;
    }
    activeTooltipAnchor = anchorEl;
    tip.dataset.lastMsg = msg;

    const textEl = tip.querySelector("#bici-custom-tooltip-text");
    const caretEl = tip.querySelector("#bici-custom-tooltip-caret");
    if (textEl && textEl.textContent !== msg) {
      textEl.textContent = msg;
    }
    tip.classList.remove("is-above");
    tip.classList.add("is-visible");

    const anchorRect = anchorEl.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768;
    const anchorCenterX = anchorRect.left + anchorRect.width / 2;

    let left = anchorCenterX - tipRect.width / 2;
    const minLeft = TOOLTIP_VIEWPORT_MARGIN_PX;
    const maxLeft = Math.max(minLeft, viewportWidth - tipRect.width - TOOLTIP_VIEWPORT_MARGIN_PX);
    if (left < minLeft) left = minLeft;
    if (left > maxLeft) left = maxLeft;

    let top = anchorRect.bottom + TOOLTIP_VERTICAL_OFFSET_PX;
    if (
      top + tipRect.height > viewportHeight - TOOLTIP_VIEWPORT_MARGIN_PX &&
      anchorRect.top - TOOLTIP_VERTICAL_OFFSET_PX - tipRect.height >= TOOLTIP_VIEWPORT_MARGIN_PX
    ) {
      top = anchorRect.top - TOOLTIP_VERTICAL_OFFSET_PX - tipRect.height;
      tip.classList.add("is-above");
    }

    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;

    if (caretEl) {
      const caretX = Math.max(
        TOOLTIP_CARET_INSET_PX,
        Math.min(tipRect.width - TOOLTIP_CARET_INSET_PX, anchorCenterX - left)
      );
      caretEl.style.left = `${Math.round(caretX)}px`;
    }
  }

  function hideCustomTooltip() {
    activeTooltipAnchor = null;
    const tip = document.getElementById(Adapter.CUSTOM_TOOLTIP_ID);
    if (tip) {
      tip.classList.remove("is-visible", "is-above");
    }
  }

  function installCustomTooltipListeners() {
    if (tooltipListenersInstalled) return;
    tooltipListenersInstalled = true;

    document.addEventListener(
      "mouseover",
      (e) => {
        const target = e.target;
        const anchor =
          target && typeof target.closest === "function"
            ? target.closest("[data-bici-tooltip]")
            : null;
        if (anchor) {
          showCustomTooltipForElement(anchor);
        } else {
          hideCustomTooltip();
        }
      },
      true
    );

    document.addEventListener(
      "mouseout",
      (e) => {
        const target = e.target;
        const anchor =
          target && typeof target.closest === "function"
            ? target.closest("[data-bici-tooltip]")
            : null;
        if (anchor && (!e.relatedTarget || !anchor.contains(e.relatedTarget))) {
          hideCustomTooltip();
        }
      },
      true
    );

    document.addEventListener("mousedown", hideCustomTooltip, true);
    document.addEventListener("keydown", hideCustomTooltip, true);
    document.addEventListener("scroll", hideCustomTooltip, true);
    window.addEventListener("resize", hideCustomTooltip);
  }

  function triggerSidebarZipAttentionShake() {
    const zipBtn = document.getElementById(Adapter.SIDEBAR_ZIP_BTN_ID);
    if (!zipBtn || zipBtn.disabled) return;
    if (zipShakeTimerId) {
      clearTimeout(zipShakeTimerId);
      zipShakeTimerId = null;
    }
    zipBtn.classList.remove("bici-zip-attention-shake");
    void zipBtn.offsetWidth;
    zipBtn.classList.add("bici-zip-attention-shake");
    zipShakeTimerId = setTimeout(() => {
      zipShakeTimerId = null;
      zipBtn.classList.remove("bici-zip-attention-shake");
    }, CONFIG.limitsAndTiming.zipAttentionShakeMs);
  }

  function installPaymentGateInterceptor() {
    installCustomTooltipListeners();
    if (paymentGateInstalled) return;
    paymentGateInstalled = true;
    document.addEventListener(
      "click",
      (e) => {
        const rawTarget = e.target;
        const btn =
          rawTarget && typeof rawTarget.closest === "function"
            ? rawTarget.closest("button, a, input[type='button'], input[type='submit']")
            : null;
        if (!btn || !Adapter.isRegisterPaymentElement(btn)) return;
        if (btn.dataset.biciLocked !== "1") return;

        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === "function") {
          e.stopImmediatePropagation();
        }
        const btnLockMsg = btn.getAttribute("data-bici-tooltip") || currentPaymentLockMessage;
        showHeaderToast(btnLockMsg);
        if (currentLockShouldShakeZip && Adapter.isCustomerMissingFromSale()) {
          triggerSidebarZipAttentionShake();
        }
      },
      true
    );
    document.addEventListener(
      "submit",
      () => {
        Adapter.safeRun("repairAjaxFormsOnSubmit", () => Adapter.repairAjaxFormActions());
      },
      false
    );
  }

  function bindDelegatedPanelEvents(container) {
    container.addEventListener("click", (e) => {
      if (zipAttachmentInFlight) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;

      // 1. Collapse / Expand toggle button, Safe Mode header Customer/ZIP button, or collapsed header bar
      if (target.closest("#bici-qt-safe-zip-btn")) {
        e.stopPropagation();
        captureBodyHeightForTransition(container);
        activePromptItem = null;
        activeZipGatePrompt = !activeZipGatePrompt;
        pendingFlipOpen = null;
        pendingFlipClose = null;
        renderPanel(container);
        return;
      }
      if (target.closest("#bici-qt-toggle-collapse")) {
        e.stopPropagation();
        activePromptItem = null;
        activeZipGatePrompt = false;
        setCollapsedState(!isCollapsed);
        renderPanel(container);
        return;
      }
      if (isCollapsed && target.closest(".bici-qt-header")) {
        activePromptItem = null;
        activeZipGatePrompt = false;
        setCollapsedState(false);
        renderPanel(container);
        return;
      }

      // 2. Back button inside Customer/ZIP Pane, Price Prompt, or Submenu
      if (target.closest("#bici-qt-back-btn")) {
        if (activeZipGatePrompt) {
          captureBodyHeightForTransition(container);
          activeZipGatePrompt = false;
          pendingFlipOpen = null;
          pendingFlipClose = null;
          renderPanel(container);
          return;
        }
        if (activePromptItem) {
          closeActivePromptToSubmenu(container);
          return;
        }
        closeActiveSubmenuToHome(container);
        return;
      }

      // 3. Home Tile click -> open Submenu
      const tileBtn = target.closest(".bici-qt-tile");
      if (tileBtn) {
        const menuKey = tileBtn.getAttribute("data-menu");
        pendingFlipOpen = { menu: menuKey, rect: tileBtn.getBoundingClientRect() };
        pendingFlipClose = null;
        activePromptItem = null;
        resetDurationMultipliers();
        activeMenu = menuKey;
        renderPanel(container);
        return;
      }

      // 4. Duration multiplier button click
      const durBtn = target.closest(".bici-bench-dur-btn");
      if (durBtn) {
        const mult = parseInt(durBtn.getAttribute("data-mult") || "1", 10) || 1;
        const menuTarget = durBtn.getAttribute("data-target");
        if (menuTarget && Object.prototype.hasOwnProperty.call(durationMultipliers, menuTarget)) {
          durationMultipliers[menuTarget] = mult;
          renderPanel(container);
        }
        return;
      }

      // 5. Submenu Item button click -> open Price Prompt (Full Mode) or add directly to cart (Safe Mode / fixed items)
      const itemBtn = target.closest(".bici-qt-item-btn");
      if (itemBtn) {
        const systemId = itemBtn.getAttribute("data-sku");
        const isPrompt = itemBtn.getAttribute("data-prompt") === "1";
        if (isPrompt && !isSafeMode() && activeMenu && CONFIG.menus[activeMenu]) {
          const itemObj = CONFIG.menus[activeMenu].items.find((it) => it.systemId === systemId);
          if (itemObj) {
            pendingFlipOpen = { sku: systemId, rect: itemBtn.getBoundingClientRect() };
            pendingFlipClose = null;
            activePromptItem = itemObj;
            renderPanel(container);
            return;
          }
        }
        const isTimed = itemBtn.getAttribute("data-timed") === "1";
        const qty = isTimed ? durationMultipliers[activeMenu] || 1 : 1;
        clearPendingCustomPrice();
        const added = Adapter.addSkuToRegister(systemId, qty, Boolean(isPrompt));
        if (!added) {
          showHeaderToast(CONFIG.messages.missingItemInputError);
          return;
        }
        if (!isSafeMode()) {
          setTimeout(
            () => Adapter.safeRun("postAddSanitize", () => Adapter.sanitizeCartAndLineEditors(clearPendingCustomPrice)),
            CONFIG.limitsAndTiming.postSaveSanitizeDelayMs
          );
        }
        if (isTimed) {
          resetDurationMultipliers();
          pendingFlipOpen = null;
          pendingFlipClose = null;
          renderPanel(container);
        }
        return;
      }

      // 6. Custom Price Preset button click
      const presetBtn = target.closest(".bici-price-preset-btn");
      if (presetBtn) {
        handleCustomPriceSubmission(container, presetBtn.getAttribute("data-preset-price"));
        return;
      }

      // 7. Customer / ZIP / Fleet button click
      const zipBtn = target.closest(".bici-zip-gate-btn");
      if (zipBtn) {
        const fleetKey = zipBtn.getAttribute("data-fleet-key");
        if (fleetKey) {
          handleQuickCustomerSubmission(container, { fleetKey });
        } else {
          handleQuickCustomerSubmission(container, { zip: zipBtn.getAttribute("data-zip") });
        }
      }
    });

    container.addEventListener("submit", (e) => {
      if (e.target && e.target.id === "bici-qt-price-form") {
        e.preventDefault();
        const inp = container.querySelector("#bici-qt-custom-price-input");
        handleCustomPriceSubmission(container, inp ? inp.value : "");
      }
    });

    container.addEventListener("input", (e) => {
      const inp = e.target;
      if (inp && inp.id === "bici-qt-custom-price-input") {
        const sanitized = Core.sanitizePriceInput(inp.value);
        if (sanitized !== inp.value) inp.value = sanitized;
        const errEl = container.querySelector("#bici-qt-price-error");
        if (errEl) errEl.style.display = "none";
      } else if (inp && inp.id === "bici-qt-custom-note-input") {
        const errEl = container.querySelector("#bici-qt-price-error");
        if (errEl) errEl.style.display = "none";
      }
    });

    container.addEventListener("keydown", (e) => {
      const inp = e.target;
      if (!inp) return;

      if (inp.id === "bici-qt-custom-note-input") {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeActivePromptToSubmenu(container);
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          const priceInp = container.querySelector("#bici-qt-custom-price-input");
          const minLen =
            activePromptItem && activePromptItem.notePrompt && activePromptItem.notePrompt.minLength
              ? activePromptItem.notePrompt.minLength
              : 3;
          const req = Boolean(
            activePromptItem && activePromptItem.notePrompt && activePromptItem.notePrompt.required
          );
          if (req && (inp.value || "").trim().length >= minLen && priceInp && !(priceInp.value || "").trim()) {
            priceInp.focus();
            return;
          }
          handleCustomPriceSubmission(container, priceInp ? priceInp.value : "");
        }
        return;
      }

      if (inp.id !== "bici-qt-custom-price-input") return;

      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        handleCustomPriceSubmission(container, inp.value);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeActivePromptToSubmenu(container);
        return;
      }
      const allowed = Core.isAllowedPriceKeystroke(
        inp.value,
        e.key,
        inp.selectionStart,
        inp.selectionEnd,
        e
      );
      if (!allowed) e.preventDefault();
    });

    if (!escapeListenerInstalled) {
      escapeListenerInstalled = true;
      document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape" || e.defaultPrevented || isCollapsed) return;
        const panel = document.getElementById(Adapter.PANEL_ROOT_ID);
        if (!panel) return;
        const activeEl = document.activeElement;
        if (
          activeEl &&
          !panel.contains(activeEl) &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "SELECT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.isContentEditable)
        ) {
          return;
        }
        if (activeZipGatePrompt) {
          e.preventDefault();
          captureBodyHeightForTransition(panel);
          activeZipGatePrompt = false;
          renderPanel(panel);
        } else if (activePromptItem) {
          e.preventDefault();
          closeActivePromptToSubmenu(panel);
        } else if (activeMenu) {
          e.preventDefault();
          closeActiveSubmenuToHome(panel);
        }
      });
    }
  }

  function mountQuickTileOverlay() {
    if (operatingMode === "off") return;
    const mountTarget = Adapter.findOverlayMountTarget(isSafeMode());
    if (!mountTarget || !mountTarget.parent) return;

    if (isSafeMode()) {
      installCustomTooltipListeners();
    } else {
      installPaymentGateInterceptor();
    }

    const panel = document.createElement("section");
    panel.id = Adapter.PANEL_ROOT_ID;
    replaceWithTrustedHtml(
      panel,
      `
      <div class="bici-qt-header">
        <div class="bici-qt-brand">
          <span class="bici-qt-badge">${Core.escapeHtml(CONFIG.branding.badgeLabel)}</span>
          <span class="bici-qt-safe-pill" id="bici-qt-safe-mode-pill" style="display:none;" data-bici-tooltip="Safe Mode active — basic 5-tile menu only">${Core.escapeHtml(
            CONFIG.branding.safeModeBadgeLabel || "SAFE MODE"
          )}</span>
          <div>
            <div class="bici-qt-title">${Core.escapeHtml(CONFIG.branding.title)}</div>
            <div class="bici-qt-subtitle" id="bici-qt-collapsed-subtitle" style="display:none;">${Core.escapeHtml(
              CONFIG.branding.collapsedSubtitle
            )}</div>
          </div>
        </div>
        <div class="bici-qt-status-toast" id="bici-qt-toast"></div>
        <div class="bici-qt-controls">
          <button type="button" class="bici-qt-header-zip-btn" id="bici-qt-safe-zip-btn" style="display:none;" data-bici-tooltip="Attach Walk-In Customer ZIP or Internal Fleet">${Core.escapeHtml(
            CONFIG.messages.customerButtonLabel
          )}</button>
          <button type="button" class="bici-qt-btn-collapse" id="bici-qt-toggle-collapse">
            ${CHEVRON_UP_SVG}
          </button>
        </div>
      </div>
      <div id="bici-qt-body"></div>
    `
    );

    mountTarget.parent.insertBefore(panel, mountTarget.beforeNode || null);
    bindDelegatedPanelEvents(panel);
    renderPanel(panel);
  }

  function runPreMountHostHooks() {
    if (isSafeMode()) return false;
    const crossPageResult = Adapter.safeRun("crossPageAutomations", () =>
      Adapter.handleCrossPageAutomations()
    );
    Adapter.safeRun("taxDiscounts", () => Adapter.filterLocationSpecificTaxDiscounts(isCollapsed));
    return crossPageResult === "discount_page" || crossPageResult === "completed_zero_sale";
  }

  const observer = new MutationObserver((mutations) => {
    if (operatingMode === "off" || Adapter.isSelfMutationBatch(mutations)) return;

    if (!isSafeMode() && pendingCustomPrice) {
      tryApplyPendingPrice();
    }
    if (observerSyncPending) return;
    observerSyncPending = true;
    setTimeout(() => {
      observerSyncPending = false;
      if (!document.body || operatingMode === "off") return;

      if (runPreMountHostHooks()) {
        return;
      }

      if (!document.getElementById(Adapter.PANEL_ROOT_ID)) {
        mountQuickTileOverlay();
      } else {
        if (!isSafeMode() && pendingCustomPrice) {
          tryApplyPendingPrice();
        }
        syncAllRegisterEnhancements();
      }
    }, 0);
  });

  function startDomLifecycle() {
    Adapter.onOperatingModeChanged((newMode) => {
      if (newMode !== operatingMode) {
        Adapter.reloadPage();
      }
    });

    Adapter.readOperatingMode((resolvedMode) => {
      operatingMode = resolvedMode;
      if (operatingMode === "off") {
        return;
      }

      if (runPreMountHostHooks()) {
        const observeRootEarly = document.body || document.documentElement;
        if (observeRootEarly) {
          observer.observe(observeRootEarly, { childList: true, subtree: true });
        }
        return;
      }

      if (!document.getElementById(Adapter.PANEL_ROOT_ID)) {
        mountQuickTileOverlay();
      } else {
        syncAllRegisterEnhancements();
      }

      const observeRoot = document.body || document.documentElement;
      if (observeRoot) {
        observer.observe(observeRoot, { childList: true, subtree: true });
      }
    });
  }

  if (document.readyState === "loading" && typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", startDomLifecycle, { once: true });
  } else {
    startDomLifecycle();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
