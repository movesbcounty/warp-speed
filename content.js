/**
 * Bici Centro — MOVE Warp-Speed Register UI Controller (`content.js`)
 *
 * Orchestrates the Warp-Speed Register panel, delegated UI events, FLIP transitions,
 * right-sidebar `Select ZIP` button, payment lock, and MutationObserver lifecycle.
 *
 * Architectural invariants:
 *   - Static shell (`.bici-qt-header`, `#bici-qt-toast`, `#bici-bench-mode-banner`, `#bici-qt-body`)
 *     is mounted ONCE so view transitions never wipe active status toasts or banner state.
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
   * Collapsed -> Empty; Select ZIP -> ZIP Picker; Home -> 7 Tiles; Submenu -> Items or Price Prompt.
   */
  function buildPanelBodyHtml() {
    if (isCollapsed) return "";

    if (activeZipGatePrompt) {
      const zipGroups = Core.getOrderedZipGroups(
        Adapter.isNorthCountyActiveShop(),
        CONFIG.zipCapture
      );
      const outZip = CONFIG.zipCapture.outOfArea;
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

      return `
        <div class="bici-qt-subpane bici-zip-gate-pane" id="bici-zip-gate-box">
          <div class="bici-qt-submenu-header">
            <div class="bici-qt-submenu-title">Select Anonymous Customer ZIP</div>
            <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" data-bici-tooltip="Back to Register" aria-label="Back to Register">
              ${BACK_ICON_SVG}
            </button>
          </div>
          ${zipSectionsHtml}
          <div class="bici-zip-gate-row">
            <div class="bici-zip-gate-group-title">${Core.escapeHtml(
              outZip.title || "Outside Santa Barbara County"
            )}</div>
            <div class="bici-zip-gate-grid">
              <button type="button" class="bici-zip-gate-btn bici-zip-gate-btn-visitor" data-zip="${Core.escapeHtml(
                outZip.zip
              )}" data-bici-tooltip="${Core.escapeHtml(outZip.tooltip || "Out of Area / Visitor")}">
                <span class="bici-zip-gate-code">${Core.escapeHtml(outZip.zip)}</span>
              </button>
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
      const presetsHtml = (activePromptItem.presets || [])
        .map(
          (amt) =>
            `<button type="button" class="bici-price-preset-btn" data-preset-price="${Core.escapeHtml(amt)}">$${Core.escapeHtml(amt)}</button>`
        )
        .join("");

      const backTitle = `Back to ${menu.title}`;
      return `
        <div class="bici-qt-subpane ${Core.escapeHtml(menu.theme)}">
          <div class="bici-qt-submenu-header">
            <div class="bici-qt-submenu-title">${Core.escapeHtml(activePromptItem.name)} — Enter or Select Price</div>
            <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" data-bici-tooltip="${Core.escapeHtml(backTitle)}" aria-label="${Core.escapeHtml(backTitle)}">
              ${BACK_ICON_SVG}
            </button>
          </div>
          <div class="bici-price-prompt-box">
            ${presetsHtml ? `<div class="bici-price-preset-row">${presetsHtml}</div>` : ""}
            <form class="bici-price-custom-row" id="bici-qt-price-form">
              <label class="bici-price-input-wrap" for="bici-qt-custom-price-input">
                <span class="bici-price-currency">$</span>
                <input type="text" inputmode="decimal" id="bici-qt-custom-price-input" placeholder="0.00" autocomplete="off" />
              </label>
              <button type="submit" class="bici-price-submit-btn" id="bici-qt-price-submit-btn">Add to Sale ↵</button>
            </form>
            <div class="bici-price-error" id="bici-qt-price-error" style="display:none;">Enter a valid dollar amount greater than $0.</div>
          </div>
        </div>
      `;
    }

    const renderItemButton = (item) => {
      let displayName = item.name;
      let displayPrice = item.promptPrice ? "$____" : Core.formatCurrency(item.unitPrice);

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
        <button type="button" class="bici-qt-item-btn" data-sku="${Core.escapeHtml(item.systemId)}" data-timed="${item.timed ? "1" : "0"}" data-prompt="${item.promptPrice ? "1" : "0"}">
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

  /**
   * Updates the header collapse controls and swaps ONLY `#bici-qt-body`, preserving `#bici-qt-toast`
   * and `#bici-bench-mode-banner` intact across renders.
   */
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
      toggleBtn.innerHTML = isCollapsed ? CHEVRON_DOWN_SVG : CHEVRON_UP_SVG;
    }

    if (bodyEl) {
      bodyEl.innerHTML = buildPanelBodyHtml();
    }

    syncAllRegisterEnhancements();
    applyPendingFlipTransition(container);

    // Focus active prompt input if present
    const focusInput = container.querySelector("#bici-qt-custom-price-input");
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

  function openZipPaneFromSidebar() {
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

  function handleSelectZipSubmission(container, rawZip) {
    if (zipAttachmentInFlight) return false;
    const parsed = Core.parseValidZipCode(
      rawZip,
      CONFIG.limitsAndTiming.zipCodeLength,
      DERIVED.allowedWalkInZips
    );
    if (!parsed.valid) return false;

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
    // Transition directly to the top-level 7-tile Home pane so outgoing & reloaded views match identically
    activeZipGatePrompt = false;
    activePromptItem = null;
    activeMenu = null;
    pendingFlipOpen = null;
    pendingFlipClose = null;
    renderPanel(container);

    const submitAttach = () => {
      cancelActiveHeightAnim(container.querySelector("#bici-qt-body"));
      const res = Adapter.attachWalkInZipCustomer(parsed.zip, isSafeMode());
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
    const parsed = Core.parseValidCustomPrice(rawValue, CONFIG.limitsAndTiming.maxCustomPriceDollars);
    if (!parsed.valid) {
      const errEl = container.querySelector("#bici-qt-price-error");
      if (errEl) errEl.style.display = "block";
      const inp = container.querySelector("#bici-qt-custom-price-input");
      if (inp) inp.focus();
      return false;
    }

    const chosen = activePromptItem;
    clearPendingCustomPrice();
    pendingCustomPrice = {
      systemId: chosen.systemId,
      priceStr: parsed.formatted,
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
   * Synchronizes the Fleet/Safety checkout banner, the right-sidebar `Select ZIP` button,
   * and the `.bici-payment-locked` guard on native `Card` / `Other payments` controls.
   */
  function syncBannerAndPaymentGate() {
    const customerMissing = Adapter.isCustomerMissingFromSale();
    const cart = Adapter.getCartSummary();
    const hasPendingCustomPrice = Boolean(
      pendingCustomPrice && Date.now() <= pendingCustomPrice.expiresAt
    );
    const gate = Core.evaluatePaymentGate({
      isCollapsed,
      customerMissing,
      hasFleetItem: cart.hasFleetItem,
      hasSafetyItem: cart.hasSafetyItem,
      hasFleetIncompatibleItem: cart.hasFleetIncompatibleItem,
      unpricedPromptItemName: cart.unpricedPromptItemName,
      hasPendingCustomPrice,
      currentTotal: cart.currentTotal,
      zeroEpsilon: CONFIG.limitsAndTiming.zeroDollarEpsilon
    });

    // Auto-close Select ZIP pane if a customer was attached or Fleet Parts disabled ZIP selection
    if (activeZipGatePrompt && gate.disableSidebarZip) {
      activeZipGatePrompt = false;
      const panel = document.getElementById(Adapter.PANEL_ROOT_ID);
      if (panel) {
        captureBodyHeightForTransition(panel);
        renderPanel(panel);
        return;
      }
    }

    if (gate.lockReason === "unpriced_item") {
      currentPaymentLockMessage = `Enter a price greater than $0 on ${cart.unpricedPromptItemName} before payment.`;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "fleet_has_customer") {
      currentPaymentLockMessage = CONFIG.messages.fleetHasCustomerPrompt;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "fleet_incompatible_mix") {
      currentPaymentLockMessage = CONFIG.messages.fleetIncompatibleMixPrompt;
      currentLockShouldShakeZip = false;
    } else if (gate.lockReason === "fleet_needs_discount") {
      currentPaymentLockMessage = CONFIG.messages.fleetNeedsDiscountPrompt;
      currentLockShouldShakeZip = false;
    } else {
      currentPaymentLockMessage = CONFIG.messages.lockedPaymentPrompt;
      currentLockShouldShakeZip = true;
    }

    // 1. Update Fleet / Safety Gear / Conflict Checkout Banner
    const banner = document.getElementById("bici-bench-mode-banner");
    if (banner) {
      const msgSpan = banner.querySelector("#bici-bench-mode-msg");
      const zeroBtn = banner.querySelector("#bici-bench-zero-btn");
      const finishBtn = banner.querySelector("#bici-bench-finish-btn");

      if (gate.bannerMode === "hidden") {
        if (banner.style.display !== "none") banner.style.display = "none";
      } else {
        if (banner.style.display !== "flex") banner.style.display = "flex";

        if (gate.bannerMode === "unpricedPromptItem") {
          banner.classList.remove("is-zeroed");
          banner.classList.add("is-conflict");
          const nextHtml = `⛔ <strong>PRICE REQUIRED:</strong> <strong>${Core.escapeHtml(
            cart.unpricedPromptItemName
          )}</strong> is still at <strong>$0</strong> — click the item in the cart to enter a price (or remove it) before payment.`;
          if (msgSpan && msgSpan.innerHTML !== nextHtml) msgSpan.innerHTML = nextHtml;
          if (zeroBtn) zeroBtn.style.display = "none";
          if (finishBtn) finishBtn.style.display = "none";
        } else if (gate.bannerMode === "fleetHasCustomerConflict") {
          banner.classList.remove("is-zeroed");
          banner.classList.add("is-conflict");
          const nextHtml =
            "⛔ <strong>FLEET PARTS CONFLICT:</strong> Internal Fleet Parts cannot be attached to a customer or ZIP — click <strong>Remove</strong> next to the customer above, or delete the Fleet Parts line.";
          if (msgSpan && msgSpan.innerHTML !== nextHtml) msgSpan.innerHTML = nextHtml;
          if (zeroBtn) zeroBtn.style.display = "none";
          if (finishBtn) finishBtn.style.display = "none";
        } else if (gate.bannerMode === "fleetIncompatibleItemConflict") {
          banner.classList.remove("is-zeroed");
          banner.classList.add("is-conflict");
          const nextHtml =
            "⛔ <strong>FLEET PARTS CONFLICT:</strong> Separate customer items (<strong>Labor, Stand Time, Donations, or Free Safety Gear</strong>) from internal <strong>Fleet Parts</strong> checkouts.";
          if (msgSpan && msgSpan.innerHTML !== nextHtml) msgSpan.innerHTML = nextHtml;
          if (zeroBtn) zeroBtn.style.display = "none";
          if (finishBtn) finishBtn.style.display = "none";
        } else if (gate.bannerMode === "fleetNeedsDiscount") {
          banner.classList.remove("is-zeroed", "is-conflict");
          const nextHtml = `🔧 <strong>FLEET PARTS CHECKOUT:</strong> Cart has <strong>${Core.escapeHtml(
            Core.formatCurrency(cart.currentTotal)
          )}</strong> in parts — click button on right to zero out via <strong>100% Shop / Fleet Use Discount ($0 Due)</strong>.`;
          if (msgSpan && msgSpan.innerHTML !== nextHtml) msgSpan.innerHTML = nextHtml;
          if (zeroBtn) zeroBtn.style.display = "inline-block";
          if (finishBtn) finishBtn.style.display = "none";
        } else if (gate.bannerMode === "fleetReadyZero") {
          banner.classList.remove("is-conflict");
          banner.classList.add("is-zeroed");
          const nextHtml =
            "✅ <strong>FLEET PARTS CHECKOUT ($0 Total Due):</strong> Ready to record! Add any parts used, or click <strong>Complete $0 Checkout →</strong> on the right.";
          if (msgSpan && msgSpan.innerHTML !== nextHtml) msgSpan.innerHTML = nextHtml;
          if (zeroBtn) zeroBtn.style.display = "none";
          if (finishBtn) {
            const label = "✓ Complete $0 Checkout →";
            if (finishBtn.textContent !== label) finishBtn.textContent = label;
            finishBtn.disabled = false;
            delete finishBtn.dataset.biciLocked;
            finishBtn.removeAttribute("aria-disabled");
            finishBtn.classList.remove("bici-payment-locked");
            finishBtn.removeAttribute("data-bici-tooltip");
            finishBtn.style.display = "inline-block";
          }
        } else {
          const needsZip = gate.bannerMode === "safetyNeedsZip";
          banner.classList.remove("is-conflict");
          banner.classList.toggle("is-zeroed", !needsZip);
          const nextHtml = needsZip
            ? "⚠️ <strong>FREE SAFETY GEAR ($0 Total Due):</strong> Click <strong>Select ZIP</strong> on the right first, then click <strong>Complete $0 Distribution Now</strong>."
            : "✅ <strong>FREE SAFETY GEAR ($0 Total Due):</strong> Customer/ZIP attached — click <strong>Complete $0 Distribution Now</strong> on the right.";
          if (msgSpan && msgSpan.innerHTML !== nextHtml) msgSpan.innerHTML = nextHtml;
          if (zeroBtn) zeroBtn.style.display = "none";
          if (finishBtn) {
            const label = "✓ Complete $0 Distribution Now →";
            if (finishBtn.textContent !== label) finishBtn.textContent = label;
            finishBtn.disabled = false;
            finishBtn.classList.toggle("bici-payment-locked", needsZip);
            if (needsZip) {
              finishBtn.dataset.biciLocked = "1";
              finishBtn.setAttribute("aria-disabled", "true");
              finishBtn.setAttribute("data-bici-tooltip", CONFIG.messages.lockedDistributionPrompt);
            } else {
              delete finishBtn.dataset.biciLocked;
              finishBtn.removeAttribute("aria-disabled");
              finishBtn.removeAttribute("data-bici-tooltip");
            }
            finishBtn.style.display = "inline-block";
          }
        }
      }
    }

    // 2. Inject & Sync Right-Sidebar `Select ZIP` Button + Payment Button Lock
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
          const zipBtn = document.createElement("button");
          zipBtn.type = "button";
          zipBtn.id = Adapter.SIDEBAR_ZIP_BTN_ID;
          zipBtn.className = "bici-sidebar-zip-btn";
          zipBtn.textContent = "Select ZIP";
          zipBtn.addEventListener("click", () => {
            if (zipBtn.disabled || !Adapter.isCustomerMissingFromSale()) return;
            openZipPaneFromSidebar();
          });
          wrap.appendChild(zipBtn);
        }
        if (!wrap.isConnected || wrap.nextElementSibling !== insertAnchor) {
          sidebarParent.insertBefore(wrap, insertAnchor);
        }
      }
    }

    if (wrap) {
      const desiredWrapDisplay = isCollapsed ? "none" : "block";
      if (wrap.style.display !== desiredWrapDisplay) wrap.style.display = desiredWrapDisplay;
      const zipBtn = wrap.querySelector(`#${Adapter.SIDEBAR_ZIP_BTN_ID}`);
      if (zipBtn) {
        const attachedZip = customerMissing ? "" : Adapter.getAttachedWalkInZip();
        const nextBtnLabel = Core.formatSidebarZipButtonLabel(
          customerMissing,
          attachedZip,
          cart.hasFleetItem
        );
        if (zipBtn.textContent !== nextBtnLabel) zipBtn.textContent = nextBtnLabel;
        zipBtn.disabled = gate.disableSidebarZip;
        zipBtn.classList.toggle("is-fleet-disabled", Boolean(customerMissing && cart.hasFleetItem));
        zipBtn.classList.toggle("is-active", Boolean(!gate.disableSidebarZip && activeZipGatePrompt));
        zipBtn.removeAttribute("title");
        const zipTooltip = !customerMissing
          ? attachedZip
            ? `ZIP ${attachedZip} attached to sale.`
            : CONFIG.messages.customerAttachedTooltip
          : cart.hasFleetItem
          ? CONFIG.messages.fleetNoZipTooltip
          : CONFIG.messages.selectZipUnsetTooltip;
        zipBtn.setAttribute("data-bici-tooltip", zipTooltip);
        // Mirror tooltip onto wrapper when button is disabled so Chrome mouseover always fires
        if (gate.disableSidebarZip) {
          wrap.setAttribute("data-bici-tooltip", zipTooltip);
        } else {
          wrap.removeAttribute("data-bici-tooltip");
        }
      }
    }

    paymentBtns.forEach((btn) => {
      const btnText = (btn.textContent || btn.value || "").replace(/\s+/g, " ").trim().toLowerCase();
      const isNativeRequestPayment = /^request payment$/i.test(btnText);
      if (gate.lockPaymentButtons) {
        btn.classList.add("bici-payment-locked");
        btn.dataset.biciLocked = "1";
        btn.setAttribute("aria-disabled", "true");
        btn.removeAttribute("title");
        if (!isNativeRequestPayment) {
          btn.setAttribute("data-bici-tooltip", currentPaymentLockMessage);
        }
      } else {
        btn.classList.remove("bici-payment-locked");
        delete btn.dataset.biciLocked;
        btn.removeAttribute("aria-disabled");
        btn.removeAttribute("data-bici-tooltip");
      }
    });
  }

  function syncSafeModeHeaderZipButton() {
    const safeZipBtn = document.getElementById("bici-qt-safe-zip-btn");
    if (!safeZipBtn) return;
    const attachedZip = Adapter.getAttachedWalkInZip();
    const hasNamedCustomer = !attachedZip && !Adapter.isCustomerMissingFromSale();
    const label = attachedZip
      ? `✓ ZIP ${attachedZip}`
      : hasNamedCustomer
      ? "✓ Customer Set"
      : "Select ZIP";
    if (safeZipBtn.textContent !== label) {
      safeZipBtn.textContent = label;
    }
    safeZipBtn.classList.toggle("is-attached", Boolean(attachedZip || hasNamedCustomer));
  }

  function syncAllRegisterEnhancements() {
    Adapter.safeRun("repairAjaxForms", () => Adapter.repairAjaxFormActions());
    if (isSafeMode()) {
      Adapter.safeRun("safeModeHeaderZip", () => syncSafeModeHeaderZipButton());
      return;
    }
    Adapter.safeRun("legacyButtons", () => Adapter.syncLegacyButtonsVisibility(isCollapsed));
    Adapter.safeRun("taxDiscounts", () => Adapter.filterLocationSpecificTaxDiscounts());
    Adapter.safeRun("sanitizeCart", () => Adapter.sanitizeCartAndLineEditors(clearPendingCustomPrice));
    Adapter.safeRun("bannerAndPaymentGate", () => syncBannerAndPaymentGate());
  }

  function ensureCustomTooltipElement() {
    let tip = document.getElementById(Adapter.CUSTOM_TOOLTIP_ID);
    if (!tip && document.body) {
      tip = document.createElement("div");
      tip.id = Adapter.CUSTOM_TOOLTIP_ID;
      tip.className = "bici-ls-tooltip";
      tip.setAttribute("role", "tooltip");
      tip.innerHTML =
        '<div class="bici-ls-tooltip-caret" id="bici-custom-tooltip-caret"></div>' +
        '<span id="bici-custom-tooltip-text"></span>';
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
    // Force reflow so rapid consecutive clicks restart the CSS keyframe shake cleanly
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
        showHeaderToast(currentPaymentLockMessage);
        if (currentLockShouldShakeZip) {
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

  /**
   * Binds a single set of delegated event listeners (`click`, `submit`, `input`, `keydown`)
   * on the persistent `#bici-quick-tile-root` element, plus document-level `Escape` navigation.
   */
  function bindDelegatedPanelEvents(container) {
    container.addEventListener("click", (e) => {
      if (zipAttachmentInFlight) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;

      // 1. Collapse / Expand toggle button, Safe Mode header Select ZIP button, or collapsed header bar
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

      // 2. Fleet / Safety Banner action buttons
      if (target.closest("#bici-bench-zero-btn")) {
        if (autoDiscountInFlight) return;
        autoDiscountInFlight = true;
        Adapter.navigateToFleetDiscountScreen();
        setTimeout(() => {
          autoDiscountInFlight = false;
        }, CONFIG.limitsAndTiming.discountInFlightResetMs);
        return;
      }
      const finishBtn = target.closest("#bici-bench-finish-btn");
      if (finishBtn) {
        if (finishBtn.dataset.biciLocked === "1" || finishBtn.classList.contains("bici-payment-locked")) {
          showHeaderToast(CONFIG.messages.lockedDistributionPrompt);
          triggerSidebarZipAttentionShake();
          return;
        }
        Adapter.navigateToCompleteZeroDollarSale();
        return;
      }

      // 3. Back button inside ZIP Pane, Price Prompt, or Submenu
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

      // 4. Home Tile click -> open Submenu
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

      // 5. Duration multiplier button click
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

      // 6. Submenu Item button click -> open Price Prompt (Full Mode) or add directly to cart (Safe Mode / fixed items)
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

      // 7. Custom Price Preset button click
      const presetBtn = target.closest(".bici-price-preset-btn");
      if (presetBtn) {
        handleCustomPriceSubmission(container, presetBtn.getAttribute("data-preset-price"));
        return;
      }

      // 8. ZIP Gate tile button click
      const zipBtn = target.closest(".bici-zip-gate-btn");
      if (zipBtn) {
        handleSelectZipSubmission(container, zipBtn.getAttribute("data-zip"));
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
      }
    });

    container.addEventListener("keydown", (e) => {
      const inp = e.target;
      if (!inp || inp.id !== "bici-qt-custom-price-input") return;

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

    // Document-level Escape steps cleanly back from ZIP Pane -> Submenu/Home, Prompt -> Submenu, or Submenu -> Home,
    // without stealing Escape when focus is inside a native Lightspeed input/select outside Warp-Speed.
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
    panel.innerHTML = `
      <div class="bici-qt-header">
        <div class="bici-qt-brand">
          <span class="bici-qt-badge">${Core.escapeHtml(CONFIG.branding.badgeLabel)}</span>
          <span class="bici-qt-safe-pill" id="bici-qt-safe-mode-pill" style="display:none;" data-bici-tooltip="Safe Mode active: cart/sidebar DOM hooks disabled">${Core.escapeHtml(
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
          <button type="button" class="bici-qt-header-zip-btn" id="bici-qt-safe-zip-btn" style="display:none;" data-bici-tooltip="Attach anonymous Walk-In Customer ZIP">Select ZIP</button>
          <button type="button" class="bici-qt-btn-collapse" id="bici-qt-toggle-collapse">
            ${CHEVRON_UP_SVG}
          </button>
        </div>
      </div>
      <div class="bici-bench-mode-banner" id="bici-bench-mode-banner" style="display:none;">
        <span id="bici-bench-mode-msg">🔧 <strong>FLEET PARTS CHECKOUT</strong></span>
        <div class="bici-bench-banner-actions">
          <button type="button" class="bici-bench-zero-btn" id="bici-bench-zero-btn" style="display:none;">Apply 100% Shop / Fleet Use ($0)</button>
          <button type="button" class="bici-bench-zero-btn" id="bici-bench-finish-btn" style="display:none;">✓ Complete $0 Checkout →</button>
        </div>
      </div>
      <div id="bici-qt-body"></div>
    `;

    mountTarget.parent.insertBefore(panel, mountTarget.beforeNode || null);
    bindDelegatedPanelEvents(panel);
    renderPanel(panel);
  }

  /**
   * Runs Full-Mode host-page hooks (location tax-discount filtering & 8s-TTL cross-page automations).
   * Returns true if the current page is a cross-page target (`disp_trans_discount` or completed `$0` payment)
   * where the register overlay should not mount.
   */
  function runPreMountHostHooks() {
    if (isSafeMode()) return false;
    Adapter.safeRun("taxDiscounts", () => Adapter.filterLocationSpecificTaxDiscounts());
    const crossPageResult = Adapter.safeRun("crossPageAutomations", () =>
      Adapter.handleCrossPageAutomations()
    );
    return crossPageResult === "discount_page" || crossPageResult === "completed_zero_sale";
  }

  // Styles are preloaded via manifest `document_start`, while JS DOM mounting and `MutationObserver`
  // start strictly once HTML parsing finishes (`DOMContentLoaded`) and operating mode is resolved.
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
