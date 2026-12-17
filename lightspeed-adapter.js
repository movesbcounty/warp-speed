/**
 * Bici Centro — Lightspeed Retail (R-Series) Host-DOM Adapter (`lightspeed-adapter.js`)
 *
 * Isolates all DOM selectors, main-world bridges, and host-page interactions with Lightspeed `register.php`.
 * If Lightspeed updates its Register HTML structure in a future release, only this adapter needs adjustment.
 */

(function (root) {
  "use strict";

  const namespace = (root.BiciWarpSpeed = root.BiciWarpSpeed || {});
  const { CONFIG, DERIVED, Core } = namespace;

  const env = Object.assign(
    {
      getPathname: () => (typeof window !== "undefined" && window.location ? window.location.pathname || "" : ""),
      navigateTo: (url) => {
        window.location.href = url;
      },
      replaceLocation: (url) => {
        window.location.replace(url);
      },
      reloadPage: () => {
        window.location.reload();
      },
      fetchRequest: (url, init) =>
        typeof content !== "undefined" && content && typeof content.fetch === "function"
          ? content.fetch(url, init)
          : window.fetch(url, init)
    },
    namespace.env || {}
  );

  const PANEL_ROOT_ID = "bici-quick-tile-root";
  const SIDEBAR_ZIP_WRAP_ID = "bici-sidebar-select-zip-wrap";
  const SIDEBAR_ZIP_BTN_ID = "bici-sidebar-select-zip-btn";
  const CUSTOM_TOOLTIP_ID = "bici-custom-tooltip";
  const HIDDEN_FIELD_CLASS = "bici-hidden-cart-editor-field";

  const PAYMENT_EXCLUDED_BUTTON_TEXTS = [
    "save as quote",
    "cancel sale",
    "apply discount",
    "set tax",
    "show notes",
    "search",
    "save",
    "cancel",
    "new",
    "+ new",
    "gift card",
    "misc.",
    "labor",
    "stand time",
    "remove",
    "learn more",
    "select zip",
    "customer / zip"
  ];

  /**
   * Executes a host-DOM subsystem safely so an unexpected Lightspeed markup change
   * logs a warning rather than interrupting other register controls.
   */
  function safeRun(subsystemName, fn) {
    try {
      return fn();
    } catch (err) {
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn(`[MOVE Warp-Speed] ${subsystemName} error:`, err);
      }
      return null;
    }
  }

  /**
   * Returns true if every DOM mutation in a batch originated inside Warp-Speed's own UI containers,
   * preventing self-triggered MutationObserver feedback loops.
   */
  function isSelfMutationBatch(mutations) {
    if (!Array.isArray(mutations) || mutations.length === 0) return false;
    return mutations.every((m) => {
      const target = m.target && m.target.nodeType === 1 ? m.target : m.target ? m.target.parentElement : null;
      return Boolean(
        target &&
          (target.closest(`#${PANEL_ROOT_ID}`) ||
            target.closest(`#${SIDEBAR_ZIP_WRAP_ID}`) ||
            target.closest(`#${CUSTOM_TOOLTIP_ID}`))
      );
    });
  }

  /**
   * Hardened main-world bridge for Lightspeed's `window.merchantos.register.addMultipleUserItems`.
   * Strictly validates numeric `itemId` and `qty` integers so arbitrary script strings can never execute.
   * Uses Firefox's native Xray `window.wrappedJSObject` when available (immune to host inline-event CSP),
   * falling back cleanly to the isolated-world DOM `onclick` bridge in Chromium browsers.
   */
  function addMerchantOsItemById(itemId, qty) {
    const idStr = String(itemId || "").trim();
    const qtyStr = String(qty || "").trim();
    if (!/^\d+$/.test(idStr) || !/^\d+$/.test(qtyStr)) return false;

    try {
      const pageWin = typeof window !== "undefined" ? window.wrappedJSObject : null;
      if (
        pageWin &&
        pageWin.merchantos &&
        pageWin.merchantos.register &&
        typeof pageWin.merchantos.register.addMultipleUserItems === "function"
      ) {
        pageWin.merchantos.register.addMultipleUserItems(idStr, qtyStr);
        return true;
      }
    } catch (_err) {
      // Fall back to DOM onclick bridge
    }

    if (!document.body || typeof document.createElement !== "function") return false;

    const bridgeBtn = document.createElement("button");
    bridgeBtn.type = "button";
    bridgeBtn.style.display = "none";
    bridgeBtn.setAttribute(
      "onclick",
      `if (window.merchantos && window.merchantos.register && typeof window.merchantos.register.addMultipleUserItems === 'function') { window.merchantos.register.addMultipleUserItems('${idStr}','${qtyStr}'); } return false;`
    );
    document.body.appendChild(bridgeBtn);
    bridgeBtn.click();
    bridgeBtn.remove();
    return true;
  }

  function isNorthCountyActiveShop() {
    const keyword = CONFIG.locationRules.northCountyShopKeyword.toLowerCase();
    const titleLower = (document.title || "").toLowerCase();
    if (titleLower.includes(keyword)) return true;
    const headerSlice = document.body ? (document.body.textContent || "").slice(0, 400).toLowerCase() : "";
    return headerSlice.includes(keyword);
  }

  /**
   * Filters context-specific `<select>` discount options:
   *   1. Hides Santa Maria exact-tax discount (ID 20) in South County and SB exact-tax discount (ID 13) in Santa Maria.
   *   2. Hides `Shop / Fleet Use - 100%` (ID 19) unless an `Internal Fleet` customer is attached (or panel is collapsed),
   *      and tracks manual selection/clearing of ID 19 so orphaned Fleet discounts can never carry onto walk-in sales.
   */
  function filterLocationSpecificTaxDiscounts(isCollapsed) {
    const isNorth = isNorthCountyActiveShop();
    const sbRule = CONFIG.locationRules.southCountyTaxDiscount;
    const smRule = CONFIG.locationRules.northCountyTaxDiscount;
    const fleetId = CONFIG.locationRules.fleetWriteoffDiscountId;
    const fleetMatch = CONFIG.locationRules.fleetWriteoffMatchText;
    const clearId = CONFIG.locationRules.clearAllDiscountsId;

    const hasRegisterItemInput = Boolean(findRegisterSearchControls().input);
    let allowFleetDiscount = Boolean(isCollapsed);
    if (!allowFleetDiscount) {
      if (hasRegisterItemInput) {
        const customerMissing = isCustomerMissingFromSale();
        const custInfo = customerMissing ? { zip: "", fleetName: "" } : getAttachedCustomerInfo();
        allowFleetDiscount = Boolean(!customerMissing && custInfo.fleetName);
      } else {
        try {
          allowFleetDiscount =
            sessionStorage.getItem(CONFIG.storageKeys.attachedFleetCustomer) === "1" ||
            Core.isExpiringTokenFresh(
              sessionStorage.getItem(CONFIG.storageKeys.autoApplyFleetDiscount),
              Date.now()
            );
        } catch (_err) {
          allowFleetDiscount = true;
        }
      }
    }
    const hideFleetDiscount = !allowFleetDiscount;

    document.querySelectorAll("select").forEach((sel) => {
      if (sel.closest(`#${PANEL_ROOT_ID}`)) return;

      if (!sel.dataset.biciFleetTrackWired) {
        const hasFleetOption = Array.from(sel.options || []).some((o) => o.value === fleetId);
        if (hasFleetOption) {
          sel.dataset.biciFleetTrackWired = "1";
          sel.addEventListener("change", () => {
            if (sel.value === fleetId) {
              markFleetDiscountActive(true);
            } else if (sel.value === clearId) {
              markFleetDiscountActive(false);
            }
          });
        }
      }

      Array.from(sel.options || []).forEach((opt) => {
        const txt = (opt.textContent || "").toLowerCase();
        if (txt.includes(sbRule.matchText) || opt.value === sbRule.id) {
          opt.hidden = isNorth;
          opt.disabled = isNorth;
          opt.style.display = isNorth ? "none" : "";
        } else if (txt.includes(smRule.matchText) || opt.value === smRule.id) {
          opt.hidden = !isNorth;
          opt.disabled = !isNorth;
          opt.style.display = !isNorth ? "none" : "";
        } else if (opt.value === fleetId || (fleetMatch && txt.includes(fleetMatch))) {
          opt.hidden = hideFleetDiscount;
          opt.disabled = hideFleetDiscount;
          opt.style.display = hideFleetDiscount ? "none" : "";
        }
      });
    });
  }

  function syncLegacyButtonsVisibility(isCollapsed) {
    const shouldHide = !isCollapsed;
    const targetBtns = [];

    CONFIG.legacyButtons.elementIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) targetBtns.push(el);
    });

    const customLabels = DERIVED.legacyCustomButtonLabels || CONFIG.legacyButtons.customButtonLabels;
    document.querySelectorAll('button[data-automation="customAddItemButton"], button').forEach((el) => {
      if (el.closest(`#${PANEL_ROOT_ID}`)) return;
      const label = (el.textContent || "").trim().toLowerCase();
      if (customLabels.includes(label)) {
        targetBtns.push(el);
      }
    });

    targetBtns.forEach((btn) => {
      btn.classList.add("bici-legacy-hidden-btn");
      btn.style.display = shouldHide ? "none" : "";
    });
    if (document.body) {
      document.body.classList.toggle("bici-hide-legacy-buttons", shouldHide);
    }
  }

  function findRegisterSearchControls() {
    const input =
      document.getElementById("add_search_item_text") ||
      document.querySelector('input[placeholder="Item"]') ||
      document.querySelector("#item_search");
    let searchBtn = document.getElementById("registerItemSearch");
    if (!searchBtn && input && input.parentElement) {
      const buttons = input.parentElement.querySelectorAll("button, input[type='submit']");
      for (const b of buttons) {
        if ((b.textContent || b.value || "").trim().toLowerCase() === "search") {
          searchBtn = b;
          break;
        }
      }
    }
    return { input, searchBtn };
  }

  /**
   * Resolves the DOM insertion target `{ parent, beforeNode }` for `#bici-quick-tile-root`.
   * Mounts at the very top of the main register column—directly ABOVE the outer Customer-bar container
   * (so the vertical order is: MOVE Warp-Speed -> Customer Selector -> Item Search -> Cart, and never
   * inside `#register_customer` where XHR customer updates replace inner HTML).
   * In Safe Mode (`allowBodyFallback = true`), if Lightspeed renamed or removed `#add_search_item_text`,
   * gracefully falls back to the top of the main register container so the 5-tile launcher still renders.
   */
  function findOverlayMountTarget(allowBodyFallback) {
    const { input } = findRegisterSearchControls();
    if (input) {
      const navBar = input.closest("nav, .register-nav, div") || input.parentElement;
      const custAnchor =
        document.querySelector("#register_customer, #customerInfo, .customer-info") ||
        (() => {
          const { input: custInput } = findCustomerSearchControls();
          return custInput ? custInput.closest("nav, form, div") || custInput.parentElement : null;
        })();

      if (custAnchor && navBar) {
        let lca = navBar.parentElement;
        while (lca && lca !== document.body && !lca.contains(custAnchor)) {
          lca = lca.parentElement;
        }
        if (lca && lca.contains(custAnchor)) {
          let topCustBlock = custAnchor;
          while (topCustBlock.parentElement && topCustBlock.parentElement !== lca) {
            topCustBlock = topCustBlock.parentElement;
          }
          if (topCustBlock.parentElement === lca) {
            return { parent: lca, beforeNode: topCustBlock };
          }
        }
      }

      if (navBar && navBar.parentElement) {
        return { parent: navBar.parentElement, beforeNode: navBar };
      }
    }
    if (!allowBodyFallback || !document.body) return null;
    if (document.getElementById("transaction_discount_select")) return null;
    const host =
      document.querySelector("#register, main, #content, .register-wrapper") || document.body;
    return { parent: host, beforeNode: host.firstElementChild || null };
  }

  function findCustomerSearchControls() {
    const input =
      document.querySelector("#find_customer_text") ||
      document.querySelector('input[data-test="register-customer-search-input"]') ||
      document.querySelector('input[placeholder="Search Customers"]') ||
      document.querySelector("#customer_search") ||
      document.querySelector("#add_search_customer_text") ||
      Array.from(document.querySelectorAll("input[type='text'], input[type='search']")).find(
        (el) =>
          !el.closest(`#${PANEL_ROOT_ID}`) &&
          (el.getAttribute("placeholder") || "").toLowerCase().includes("customer")
      );
    let searchBtn =
      document.querySelector("#searchCustomerButton") ||
      document.querySelector('button[data-test="register-customer-search-button"]');
    if (!searchBtn && input && input.closest("form, div")) {
      const parent = input.closest("form, div");
      const btns = parent.querySelectorAll("button, input[type='submit']");
      for (const b of btns) {
        if ((b.textContent || b.value || "").trim().toLowerCase() === "search") {
          searchBtn = b;
          break;
        }
      }
    }
    return { input, searchBtn };
  }

  /**
   * Repairs Lightspeed's native `Delete All` / XHR bug where `ajax_forms.php` re-renders or mutates
   * register `<form>` elements with `action="/ajax_forms.php"`, which otherwise navigates the browser
   * tab to a blank `https://us.merchantos.com/ajax_forms.php` page on the next customer or item search.
   */
  function repairAjaxFormActions() {
    document.querySelectorAll("form").forEach((form) => {
      if (form.closest(`#${PANEL_ROOT_ID}`)) return;
      const attrAction = form.getAttribute("action") || "";
      const propAction = typeof form.action === "string" ? form.action : "";
      if (/ajax_forms\.php/i.test(attrAction) || /ajax_forms\.php/i.test(propAction)) {
        form.setAttribute("action", "/register.php");
      }
    });
  }

  function submitLightspeedSearchInput(inputEl, searchBtn, queryText) {
    if (!inputEl) return false;
    repairAjaxFormActions();
    inputEl.focus();
    setNativeInputValue(inputEl, queryText);
    if (searchBtn) {
      searchBtn.click();
    } else {
      dispatchEnterKeySequence(inputEl);
    }
    return true;
  }

  function setNativeInputValue(inputEl, val) {
    const proto =
      inputEl && inputEl.tagName === "TEXTAREA" && window.HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement && window.HTMLInputElement.prototype;
    const desc = proto ? Object.getOwnPropertyDescriptor(proto, "value") : null;
    if (desc && typeof desc.set === "function") {
      desc.set.call(inputEl, val);
    } else {
      inputEl.value = val;
    }
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function dispatchEnterKeySequence(inputEl) {
    if (!inputEl) return;
    ["keydown", "keypress", "keyup"].forEach((evName) => {
      inputEl.dispatchEvent(
        new KeyboardEvent(evName, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
    });
  }

  function isElementRendered(el) {
    if (!el || !el.isConnected) return false;
    if (el.offsetParent !== null) return true;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
  }

  function isCustomerMissingFromSale() {
    const { input } = findCustomerSearchControls();
    return isElementRendered(input);
  }

  /**
   * Inspects Lightspeed's attached-customer header to extract `{ zip, fleetName }`
   * (e.g. `{ zip: "93101", fleetName: "" }`, `{ zip: "", fleetName: "Education" }`,
   * or `{ zip: "", fleetName: "" }` when a regular named customer is attached).
   * Once an explicit customer header container is found with text, returns immediately
   * without scanning full-page text so cart notes or UI copy cannot spoof customer status.
   */
  function getAttachedCustomerInfo() {
    const acronyms = CONFIG.zipCapture && CONFIG.zipCapture.preservedAcronyms;
    const candidateSelectors = [
      "#customerInfo",
      "#register_customer",
      ".customer-info",
      ".customer-name"
    ];
    for (const sel of candidateSelectors) {
      const el = document.querySelector(sel);
      if (el && !el.closest(`#${PANEL_ROOT_ID}`)) {
        const txt = (el.textContent || "").trim();
        if (!txt) continue;
        const zip = Core.extractWalkInZipFromCustomerText(txt);
        if (zip) return { zip, fleetName: "" };
        const fleetName = Core.extractFleetNameFromCustomerText(txt, acronyms);
        return { zip: "", fleetName };
      }
    }
    const pageSlice = getVisiblePageText().slice(0, 1600);
    const zip = Core.extractWalkInZipFromCustomerText(pageSlice);
    if (zip) return { zip, fleetName: "" };
    const fleetName = Core.extractFleetNameFromCustomerText(pageSlice, acronyms);
    return { zip: "", fleetName };
  }

  function isLiveRegisterPhpPath() {
    return /\/register\.php$/i.test(env.getPathname());
  }

  /**
   * Attaches either a Walk-In ZIP (`selection.zip`) or an Internal Program Fleet (`selection.fleetKey`)
   * customer profile, preferring direct `select_customer&customer_id=<id>` on live `register.php`.
   */
  function attachQuickCustomer(selection, allowMissingSearchDom) {
    let mappedCustomerId = null;
    let searchQuery = "";

    if (selection && selection.zip) {
      mappedCustomerId = DERIVED.zipToCustomerId ? DERIVED.zipToCustomerId[selection.zip] : null;
      searchQuery = CONFIG.zipCapture.customerSearchPrefix + selection.zip;
    } else if (selection && selection.fleetKey) {
      const fleetSpec = DERIVED.fleetByKey ? DERIVED.fleetByKey[selection.fleetKey] : null;
      if (!fleetSpec) return { ok: false };
      mappedCustomerId = fleetSpec.customerId;
      searchQuery = fleetSpec.searchQuery;
    } else {
      return { ok: false };
    }

    const { input, searchBtn } = findCustomerSearchControls();

    // If the customer search box exists in the DOM but is hidden, a customer is already attached—never overwrite it.
    if (input && !isElementRendered(input)) {
      return { ok: false };
    }

    if (!input) {
      if (allowMissingSearchDom && mappedCustomerId && isLiveRegisterPhpPath()) {
        env.navigateTo(`register.php?form_name=select_customer&customer_id=${encodeURIComponent(mappedCustomerId)}`);
        return { ok: true };
      }
      return { ok: false };
    }

    if (mappedCustomerId && isLiveRegisterPhpPath()) {
      env.navigateTo(`register.php?form_name=select_customer&customer_id=${encodeURIComponent(mappedCustomerId)}`);
      return { ok: true };
    }

    submitLightspeedSearchInput(input, searchBtn, searchQuery);
    return { ok: true };
  }

  function hasMerchantOsRegisterBridge() {
    const registerSearchBtn = document.getElementById("registerItemSearch");
    if (
      registerSearchBtn &&
      (registerSearchBtn.getAttribute("onclick") || "").includes("merchantos.register")
    ) {
      return true;
    }
    return isLiveRegisterPhpPath();
  }

  function addSkuToRegister(systemId, qty, isCustomPricePrompt) {
    const internalItemId = DERIVED.systemIdToItemId[systemId];
    const qtyCount = Math.max(1, parseInt(qty || 1, 10) || 1);

    if (!isCustomPricePrompt && internalItemId && hasMerchantOsRegisterBridge()) {
      return addMerchantOsItemById(internalItemId, qtyCount);
    }

    const { input, searchBtn } = findRegisterSearchControls();
    if (input) {
      return submitLightspeedSearchInput(input, searchBtn, systemId);
    }

    if (internalItemId && hasMerchantOsRegisterBridge()) {
      return addMerchantOsItemById(internalItemId, qtyCount);
    }
    return false;
  }

  function isZeroOrEmptyPriceInput(ctrl) {
    if (!ctrl || ctrl.tagName !== "INPUT") return false;
    const raw = (ctrl.value || "").replace(/[$,\s]/g, "");
    if (raw === "") return true;
    const n = parseFloat(raw);
    return Number.isFinite(n) && Math.abs(n) < CONFIG.limitsAndTiming.zeroDollarEpsilon;
  }

  function findCartRowSaveButton(scope) {
    if (!scope) return null;
    return (
      scope.querySelector('[onclick*="submitInlineEditLine"]') ||
      Array.from(
        scope.querySelectorAll("button, input[type='submit'], input[type='button'], a.button, a[onclick]")
      ).find((b) => {
        const t = (b.textContent || b.value || "").trim().toLowerCase();
        return t === "save" || t === "done" || t === "ok";
      }) ||
      null
    );
  }

  function isCartItemTitleLink(a) {
    if (!a) return false;
    const text = (a.textContent || "").trim();
    if (text.length <= 2) return false;
    const lower = text.toLowerCase();
    if (lower === "cancel" || lower === "delete" || lower === "remove" || lower === "save" || lower === "edit") {
      return false;
    }
    const auto = (a.getAttribute("data-automation") || "").toLowerCase();
    if (auto.includes("trash") || auto.includes("delete") || auto.includes("remove") || auto.includes("cancel")) {
      return false;
    }
    const onclick = (a.getAttribute("onclick") || "").toLowerCase();
    if (onclick.includes("removeline") || onclick.includes("cancelinlineedit") || onclick.includes("deleteline")) {
      return false;
    }
    return true;
  }

  function findOutermostCartRow(el, boundaryTable) {
    let cur = el ? el.closest("tr") : null;
    while (cur && cur.parentElement) {
      const parentTr = cur.parentElement.closest("tr");
      if (!parentTr || (boundaryTable && !boundaryTable.contains(parentTr))) {
        break;
      }
      cur = parentTr;
    }
    return cur;
  }

  /**
   * Wires item title links in both collapsed (`tr.popdisplay_line`) and expanded (`tr.edit_row`,
   * including nested `<table id="transaction_line_...">` headers whose native `href` points to
   * BackOffice `item.views.item`) cart rows so clicking an expanded item's title always blocks
   * navigation to Item Details and saves/collapses the row.
   */
  function wireCartRowCollapseLinks(table, onCollapseClickResetPending) {
    if (!table) return;
    table.querySelectorAll("a").forEach((descLink) => {
      if (descLink.dataset.biciCollapseWired) return;
      if (!isCartItemTitleLink(descLink)) return;

      descLink.dataset.biciCollapseWired = "1";
      descLink.title = "Click to expand or collapse item details";
      descLink.addEventListener(
        "click",
        (e) => {
          if (typeof onCollapseClickResetPending === "function") {
            onCollapseClickResetPending();
          }

          const topRow = findOutermostCartRow(descLink);
          const enclosingEditRow =
            descLink.closest("tr.edit_row") ||
            (descLink.closest(".line-edit") ? descLink.closest(".line-edit").closest("tr") : null) ||
            (topRow &&
            (topRow.classList.contains("edit_row") ||
              Boolean(
                topRow.querySelector(
                  ".line-edit, [onclick*='submitInlineEditLine'], input[name*='edit_item'], select[name*='employee']"
                )
              ))
              ? topRow
              : null);

          const isItemDetailsHref = /item\.views\.item/i.test(descLink.getAttribute("href") || "");

          if (enclosingEditRow || isItemDetailsHref) {
            e.preventDefault();
            e.stopPropagation();
            const scope = enclosingEditRow || topRow;
            const saveBtn = findCartRowSaveButton(scope);
            if (saveBtn) {
              saveBtn.click();
              return;
            }
            const firstInput = scope ? scope.querySelector(`input:not(.${HIDDEN_FIELD_CLASS})`) : null;
            if (firstInput) {
              dispatchEnterKeySequence(firstInput);
            }
            return;
          }

          const ownerRow = topRow || descLink.closest("tr");
          const nextRow = ownerRow ? ownerRow.nextElementSibling : null;
          const siblingEditScope =
            nextRow &&
            (nextRow.classList.contains("edit_row") ||
              (nextRow.textContent || "").toLowerCase().includes("employee") ||
              Boolean(nextRow.querySelector(".line-edit, [onclick*='InlineEditLine']")))
              ? nextRow
              : ownerRow;

          if (!siblingEditScope) return;
          const saveBtn = findCartRowSaveButton(siblingEditScope);
          const hasExpandedControls =
            siblingEditScope.querySelectorAll("select").length > 0 || Boolean(saveBtn);

          if (hasExpandedControls && saveBtn) {
            e.preventDefault();
            e.stopPropagation();
            saveBtn.click();
          } else if (hasExpandedControls) {
            const firstInput = siblingEditScope.querySelector(`input:not(.${HIDDEN_FIELD_CLASS})`);
            if (firstInput) {
              e.preventDefault();
              e.stopPropagation();
              dispatchEnterKeySequence(firstInput);
            }
          }
        },
        true
      );
    });
  }

  /**
   * Populates a pending custom price into Lightspeed's newly opened `tr.edit_row` inline editor
   * and saves/collapses the row. Verifies `itemId` when present in `submitInlineEditLine` so a
   * custom price cannot be written onto an unrelated open edit row.
   */
  function applyPendingCustomPriceToEditRow(pendingPrice) {
    if (!pendingPrice) return false;
    const expectedItemId = DERIVED.systemIdToItemId[pendingPrice.systemId] || null;
    const editRows = Array.from(document.querySelectorAll("tr.edit_row"));

    for (let i = editRows.length - 1; i >= 0; i--) {
      const editRow = editRows[i];
      if (expectedItemId) {
        const saveBtnWithOnclick = editRow.querySelector('button[onclick*="submitInlineEditLine"]');
        if (saveBtnWithOnclick) {
          const onclickStr = saveBtnWithOnclick.getAttribute("onclick") || "";
          const itemIdMatch = onclickStr.match(/['"](\d+)['"]\s*\)/);
          if (itemIdMatch && itemIdMatch[1] !== expectedItemId) {
            continue;
          }
        }
      }

      const priceInput = editRow.querySelector(
        'input[name="edit_item_price"], input[id^="edit_item_price_"], input[name*="price"]'
      );
      if (priceInput && isZeroOrEmptyPriceInput(priceInput)) {
        setNativeInputValue(priceInput, pendingPrice.priceStr);
        if (pendingPrice.noteStr) {
          const noteInput = editRow.querySelector(
            'textarea[name="edit_item_note"], textarea[id^="inline_edit_note_"], textarea.item_note, input[name="edit_item_note"]'
          );
          if (noteInput) {
            setNativeInputValue(noteInput, pendingPrice.noteStr);
          }
        }
        const saveBtn = findCartRowSaveButton(editRow);
        if (saveBtn) {
          saveBtn.click();
        } else {
          dispatchEnterKeySequence(priceInput);
        }
        return true;
      }
    }
    return false;
  }

  function extractDirectLabelText(el) {
    if (!el) return "";
    return Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent || "")
      .join(" ")
      .trim()
      .toLowerCase()
      .replace(/[.:]+$/, "");
  }

  function canSafelyHideFieldWrapper(wrapper) {
    if (!wrapper) return false;
    const tag = wrapper.tagName;
    if (tag === "TR" || tag === "TBODY" || tag === "TABLE") return false;
    if (tag === "TD" && wrapper.classList.contains("line-edit")) return false;
    const wrapperText = (wrapper.textContent || "").toLowerCase();
    if (
      wrapper.querySelector(
        "button, textarea, a[data-automation='saleLineItemDescriptionLink'], [onclick*='InlineEditLine']"
      )
    ) {
      return false;
    }
    if (
      wrapperText.includes("qty") ||
      wrapperText.includes("quantity") ||
      wrapper.querySelector("input[name*='qty'], input[name*='quantity']")
    ) {
      return false;
    }
    if (
      wrapperText.includes("price") ||
      wrapperText.includes("discount") ||
      wrapper.querySelector("input[name*='price'], select[name*='discount'], input[name*='discount']")
    ) {
      return false;
    }
    return true;
  }

  function getRegisterCartTables() {
    return Array.from(document.querySelectorAll("table")).filter(
      (t) => !t.closest(`#${PANEL_ROOT_ID}`) && !t.closest(".totals, #totals")
    );
  }

  /**
   * Cleans up Lightspeed's cart table & expanded inline editors (`tr.edit_row`):
   *   - Strips legacy `(10 Min Min)` suffix from Acoustic Bike Labor if cached.
   *   - Wires item description links so clicking an already-expanded row saves & collapses it.
   *   - Hides `Employee` across ALL expanded cart rows via CSS `display: none` (preserving default `employee_id` on save).
   *   - Hides `Tax` & `Tax Class` on Tiles 1–5 while preserving `Price`, `Discount`, `Qty`, and `Note`.
   *   - Injects live duration badges (`× 10m = 30 mins`) next to Qty inputs on timed items.
   */
  function sanitizeCartAndLineEditors(onCollapseClickResetPending) {
    const tables = getRegisterCartTables();
    tables.forEach((table) => {
      table.querySelectorAll("a, span, td").forEach((el) => {
        if (el.children.length === 0 && el.textContent && el.textContent.includes("(10 Min Min)")) {
          el.textContent = el.textContent.replace("(10 Min Min)", "(10 Min)");
        }
      });

      wireCartRowCollapseLinks(table, onCollapseClickResetPending);

      const rows = Array.from(table.querySelectorAll("tr"));
      const pairedEditRows = new Set();
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (pairedEditRows.has(row)) {
          continue;
        }
        const rowText = (row.textContent || "").toLowerCase();
        const hideTax = DERIVED.hideTaxDescriptions.some((desc) => rowText.includes(desc));
        const timedSpec = DERIVED.timedSpecsByDesc.find((spec) => rowText.includes(spec.match));
        const isExpandedEditRow =
          row.classList.contains("edit_row") ||
          Boolean(
            row.querySelector(
              ".line-edit, [onclick*='InlineEditLine'], select[name*='employee'], select[id*='employee'], input[name*='edit_item']"
            )
          );

        if (!hideTax && !timedSpec && !isExpandedEditRow) {
          continue;
        }

        const candidateContainers = [row];
        if (rows[i + 1]) {
          const nextRow = rows[i + 1];
          const nextText = (nextRow.textContent || "").toLowerCase();
          const nextIsAnotherItem =
            nextRow.classList.contains("popdisplay_line") ||
            nextRow.getAttribute("data-automation") === "saleLineItem" ||
            DERIVED.hideTaxDescriptions.some((desc) => nextText.includes(desc)) ||
            DERIVED.newPartsDescriptions.some((desc) => nextText.includes(desc));
          if (
            nextRow.classList.contains("edit_row") ||
            !nextIsAnotherItem ||
            nextText.includes("tax class") ||
            nextText.includes("employee") ||
            nextText.includes("nutrition")
          ) {
            candidateContainers.push(nextRow);
            pairedEditRows.add(nextRow);
          }
        }

        const baseMode = hideTax ? "1" : "0";

        candidateContainers.forEach((container) => {
          const controlCount = container.querySelectorAll("input, select").length;
          const modeSig = `${baseMode}:${controlCount}`;
          if (container.dataset.biciSanitizedMode !== modeSig) {
            container.dataset.biciSanitizedMode = modeSig;

            // 1. Hide matching Employee / Tax field labels & wrappers
            container.querySelectorAll("label, th, td, div, span").forEach((el) => {
              if (el.children.length > 3) return;
              if (el.tagName === "TH" && el.closest("thead")) return;

              const ownText =
                el.tagName === "LABEL" || el.children.length <= 1 ? extractDirectLabelText(el) : "";
              const raw = ownText || (el.textContent || "").trim().toLowerCase().replace(/[.:]+$/, "");

              const isEmployeeLabel = raw === "employee";
              const isTaxLabel = raw === "tax" || raw === "tax class" || raw === "taxable";
              if (isEmployeeLabel || (hideTax && isTaxLabel)) {
                const fieldGroup =
                  el.closest(".field, .form-group, .control-group, li") ||
                  (el.tagName === "LABEL" && el.parentElement && el.parentElement.children.length <= 3
                    ? el.parentElement
                    : null);
                if (fieldGroup && canSafelyHideFieldWrapper(fieldGroup)) {
                  fieldGroup.classList.add(HIDDEN_FIELD_CLASS);
                } else if (canSafelyHideFieldWrapper(el)) {
                  el.classList.add(HIDDEN_FIELD_CLASS);
                  if (el.nextElementSibling) {
                    const nextTag = el.nextElementSibling.tagName;
                    if (nextTag === "INPUT" || nextTag === "SELECT" || nextTag === "SPAN" || nextTag === "DIV") {
                      el.nextElementSibling.classList.add(HIDDEN_FIELD_CLASS);
                    }
                  }
                }
              }
            });

            // 2. Hide matching Employee / Tax input & select controls (preserving default values)
            container.querySelectorAll("input, select").forEach((ctrl) => {
              const ident = (
                (ctrl.name || "") +
                " " +
                (ctrl.id || "") +
                " " +
                (ctrl.className || "") +
                " " +
                (ctrl.getAttribute("data-test") || "") +
                " " +
                (ctrl.getAttribute("data-automation") || "")
              ).toLowerCase();

              const optionText =
                ctrl.tagName === "SELECT"
                  ? Array.from(ctrl.options || [])
                      .map((o) => (o.textContent || "").trim().toLowerCase())
                      .join(" | ")
                  : "";

              const prevLabelText =
                ctrl.previousElementSibling && ctrl.previousElementSibling.tagName === "LABEL"
                  ? extractDirectLabelText(ctrl.previousElementSibling)
                  : "";
              const parentLabelOwnText =
                ctrl.parentElement && ctrl.parentElement.tagName === "LABEL"
                  ? extractDirectLabelText(ctrl.parentElement)
                  : "";

              const isEmployeeControl =
                ident.includes("employee") ||
                prevLabelText === "employee" ||
                parentLabelOwnText === "employee";

              const isTaxClassDropdown =
                ctrl.tagName === "SELECT" &&
                optionText.includes("item") &&
                optionText.includes("labor") &&
                (optionText.includes("nutrition") || optionText.length < 60);

              const isTaxControl =
                isTaxClassDropdown ||
                ident.includes("tax_class") ||
                ident.includes("taxclass") ||
                ident.includes("taxable") ||
                (ident.includes("tax") && !ident.includes("syntax")) ||
                (ctrl.type === "checkbox" &&
                  ctrl.parentElement &&
                  (ctrl.parentElement.textContent || "").toLowerCase().includes("tax"));

              if (isEmployeeControl || (hideTax && isTaxControl)) {
                ctrl.classList.add(HIDDEN_FIELD_CLASS);
                if (
                  ctrl.previousElementSibling &&
                  ctrl.previousElementSibling.tagName === "LABEL" &&
                  isEmployeeControl
                ) {
                  ctrl.previousElementSibling.classList.add(HIDDEN_FIELD_CLASS);
                }
                const parentWrapper =
                  ctrl.closest("label, .field, .form-group, .select-wrapper") || ctrl.parentElement;
                if (parentWrapper && canSafelyHideFieldWrapper(parentWrapper)) {
                  parentWrapper.classList.add(HIDDEN_FIELD_CLASS);
                }
              }
            });
          }

          // 3. Inject or update live timed-item duration badges next to Qty inputs
          if (timedSpec) {
            const qtyInputs = Array.from(container.querySelectorAll("input")).filter((inp) => {
              const idStr = ((inp.name || "") + " " + (inp.id || "") + " " + (inp.className || "")).toLowerCase();
              const val = (inp.value || "").trim();
              return (
                (idStr.includes("qty") || idStr.includes("quantity") || inp.type === "number" || /^\d+$/.test(val)) &&
                !idStr.includes("price") &&
                !idStr.includes("discount") &&
                !inp.classList.contains(HIDDEN_FIELD_CLASS)
              );
            });

            qtyInputs.forEach((qtyInput) => {
              let badge = qtyInput.parentElement.querySelector(".bici-time-calc-badge");
              if (!badge) {
                badge = document.createElement("span");
                badge.className = "bici-time-calc-badge";
                qtyInput.insertAdjacentElement("afterend", badge);
              }
              const newLabel = Core.formatTimedItemDurationBadge(
                qtyInput.value,
                timedSpec.mins,
                timedSpec.unitLabel
              );
              if (badge.textContent !== newLabel) {
                badge.textContent = newLabel;
              }
              if (!qtyInput.dataset.biciTimeWired) {
                qtyInput.dataset.biciTimeWired = "1";
                const updateBadge = () => {
                  badge.textContent = Core.formatTimedItemDurationBadge(
                    qtyInput.value,
                    timedSpec.mins,
                    timedSpec.unitLabel
                  );
                };
                qtyInput.addEventListener("input", updateBadge);
                qtyInput.addEventListener("change", updateBadge);
              }
            });
          }
        });
      }
    });
  }

  function getCartSummary() {
    const tables = getRegisterCartTables();
    const itemRows = [];
    let hasOpenEditRow = false;

    tables.forEach((t) => {
      Array.from(t.querySelectorAll("tr")).forEach((tr) => {
        if (tr.closest("thead, tfoot")) return;
        if (tr.classList.contains("edit_row")) {
          hasOpenEditRow = true;
          return;
        }
        const isLightspeedLineRow =
          tr.classList.contains("popdisplay_line") ||
          tr.getAttribute("data-automation") === "saleLineItem" ||
          /^line_\d+/i.test(tr.id || "") ||
          Boolean(
            tr.querySelector(
              'a[data-automation="saleLineItemDescriptionLink"], a[data-automation="trashBinButton"], a[onclick*="removeLine"], input[id^="transaction_line_qout_"]'
            )
          );
        if (isLightspeedLineRow) {
          itemRows.push(tr);
        }
      });
    });

    const hasFleetIncompatibleItem = itemRows.some((tr) => {
      const rowTxt = (tr.textContent || "").toLowerCase();
      return DERIVED.fleetConflictDescriptions.some((desc) => rowTxt.includes(desc));
    });

    let unpricedPromptItemName = "";
    for (const tr of itemRows) {
      const rowRaw = tr.textContent || "";
      const rowLower = rowRaw.toLowerCase();
      const matchedPromptSpec = DERIVED.promptPriceSpecs.find((spec) => rowLower.includes(spec.lsDescLower));
      if (!matchedPromptSpec) continue;

      const nextSibling = tr.nextElementSibling;
      const openPriceInput =
        nextSibling && nextSibling.classList.contains("edit_row")
          ? nextSibling.querySelector('input[name="edit_item_price"], input[id^="edit_item_price_"], input[name*="price"]')
          : null;
      if (openPriceInput && isZeroOrEmptyPriceInput(openPriceInput)) {
        unpricedPromptItemName = matchedPromptSpec.displayName;
        break;
      }

      const dollarRegex = /\$([0-9,]+(?:\.[0-9]{1,2})?)/g;
      let m = null;
      let hasPositiveDollarOnRow = false;
      while ((m = dollarRegex.exec(rowRaw)) !== null) {
        const amt = parseFloat(m[1].replace(/,/g, "")) || 0;
        if (amt > CONFIG.limitsAndTiming.zeroDollarEpsilon) {
          hasPositiveDollarOnRow = true;
          break;
        }
      }
      if (!hasPositiveDollarOnRow) {
        unpricedPromptItemName = matchedPromptSpec.displayName;
        break;
      }
    }

    let currentTotal = 0;
    let foundTotalsPanel = false;
    const totalsContainers = document.querySelectorAll(
      '.totals, #totals, aside, [role="complementary"], table'
    );
    totalsContainers.forEach((tc) => {
      if (tc.closest(`#${PANEL_ROOT_ID}`)) return;
      const parsed = Core.extractTotalDollarsFromText(tc.textContent || "");
      if (parsed.found) {
        foundTotalsPanel = true;
        currentTotal = parsed.total;
      }
    });

    if (!foundTotalsPanel && itemRows.length > 0) {
      currentTotal = itemRows.reduce((sum, tr) => {
        const subCell = tr.querySelector(".popdisplay_subtotal, td:last-child");
        const raw = subCell ? subCell.textContent || "" : "";
        const m = raw.match(/\$([0-9,]+\.[0-9]{2})/);
        return sum + (m ? parseFloat(m[1].replace(/,/g, "")) || 0 : 0);
      }, 0);
    }

    return {
      hasItems: itemRows.length > 0 || hasOpenEditRow,
      hasFleetIncompatibleItem,
      unpricedPromptItemName,
      currentTotal
    };
  }

  function isOtherPaymentsElement(btn) {
    if (!btn) return false;
    const rawText = (btn.textContent || btn.value || "").replace(/\s+/g, " ").trim().toLowerCase();
    const id = (btn.id || "").toLowerCase();
    const onclickAttr = (btn.getAttribute("onclick") || "").toLowerCase();
    const hrefAttr = (btn.getAttribute("href") || "").toLowerCase();
    return (
      id === "otherpaymentsbutton" ||
      onclickAttr.includes("form_name=payment") ||
      hrefAttr.includes("form_name=payment") ||
      /^other payments?$/i.test(rawText)
    );
  }

  function isRegisterPaymentElement(btn) {
    if (!btn) return false;
    if (
      btn.id === SIDEBAR_ZIP_BTN_ID ||
      btn.closest(`#${SIDEBAR_ZIP_WRAP_ID}`) ||
      btn.closest(`#${PANEL_ROOT_ID}`)
    ) {
      return false;
    }
    const { input } = findRegisterSearchControls();
    if (!input) return false;

    const rawText = (btn.textContent || btn.value || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (PAYMENT_EXCLUDED_BUTTON_TEXTS.includes(rawText)) return false;

    const id = (btn.id || "").toLowerCase();
    const autoAttr = (btn.getAttribute("data-automation") || "").toLowerCase();

    if (
      id === "paymentbutton" ||
      id === "cardpaymentbutton" ||
      autoAttr === "paymentbutton" ||
      autoAttr.includes("payment") ||
      isOtherPaymentsElement(btn)
    ) {
      return true;
    }

    return (
      /^card(?:\s+\d+\s+items?)?$/i.test(rawText) ||
      /^request payment$/i.test(rawText) ||
      /^payment$/i.test(rawText)
    );
  }

  function findRegisterPaymentElements() {
    const { input } = findRegisterSearchControls();
    if (!input) return [];
    return Array.from(document.querySelectorAll("button, a, input[type='button'], input[type='submit']")).filter(
      (el) => isRegisterPaymentElement(el)
    );
  }

  function setExpiringSessionAction(storageKey) {
    const token = Core.createExpiringToken(Date.now(), CONFIG.limitsAndTiming.crossPageActionTtlMs);
    sessionStorage.setItem(storageKey, token);
  }

  function consumeFreshSessionAction(storageKey) {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return false;
    sessionStorage.removeItem(storageKey);
    return Core.isExpiringTokenFresh(raw, Date.now());
  }

  /**
   * Extracts host-page text while stripping scripts, styles, and Warp-Speed's own injected
   * containers (`#bici-quick-tile-root`, `#bici-sidebar-select-zip-wrap`, `#bici-custom-tooltip`)
   * so extension UI copy can never contaminate host payment-balance or customer checks.
   */
  function getVisiblePageText() {
    if (!document.body) return "";
    const clone = document.body.cloneNode(true);
    clone
      .querySelectorAll(
        `script, style, noscript, template, #${PANEL_ROOT_ID}, #${SIDEBAR_ZIP_WRAP_ID}, #${CUSTOM_TOOLTIP_ID}`
      )
      .forEach((el) => el.remove());
    return clone.textContent || "";
  }

  function isPaymentScreenZeroBalance() {
    return !Core.hasPositivePaymentBalance(
      getVisiblePageText(),
      CONFIG.limitsAndTiming.zeroDollarEpsilon
    );
  }

  function hasBrowserStorageLocal() {
    return Boolean(
      typeof browser !== "undefined" &&
        browser &&
        browser.storage &&
        browser.storage.local &&
        typeof browser.storage.local.get === "function"
    );
  }

  function hasChromeStorageLocal() {
    return Boolean(
      typeof chrome !== "undefined" &&
        chrome &&
        chrome.storage &&
        chrome.storage.local &&
        typeof chrome.storage.local.get === "function"
    );
  }

  function readOperatingMode(callback) {
    const key = CONFIG.storageKeys.operatingMode;
    if (hasBrowserStorageLocal()) {
      try {
        const maybePromise = browser.storage.local.get([key]);
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(
            (res) => {
              const raw = res && Object.prototype.hasOwnProperty.call(res, key) ? res[key] : null;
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
    if (hasChromeStorageLocal()) {
      try {
        chrome.storage.local.get([key], (res) => {
          const raw = res && Object.prototype.hasOwnProperty.call(res, key) ? res[key] : null;
          callback(Core.normalizeOperatingMode(raw));
        });
        return;
      } catch (_err) {
        // Fall through to localStorage fallback
      }
    }
    try {
      callback(Core.normalizeOperatingMode(localStorage.getItem(key)));
    } catch (_err) {
      callback(CONFIG.operatingModes.defaultMode);
    }
  }

  function onOperatingModeChanged(onNewMode) {
    const key = CONFIG.storageKeys.operatingMode;
    const storageNamespace =
      (typeof browser !== "undefined" && browser && browser.storage) ||
      (typeof chrome !== "undefined" && chrome && chrome.storage) ||
      null;
    if (
      storageNamespace &&
      storageNamespace.onChanged &&
      typeof storageNamespace.onChanged.addListener === "function"
    ) {
      storageNamespace.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes || !changes[key]) return;
        onNewMode(Core.normalizeOperatingMode(changes[key].newValue));
      });
    }
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("storage", (ev) => {
        if (ev && ev.key === key) {
          onNewMode(Core.normalizeOperatingMode(ev.newValue));
        }
      });
    }
  }

  function readCollapsedState() {
    try {
      return sessionStorage.getItem(CONFIG.storageKeys.panelCollapsed) === "1";
    } catch (_err) {
      return false;
    }
  }

  function writeCollapsedState(collapsed) {
    try {
      if (collapsed) {
        sessionStorage.setItem(CONFIG.storageKeys.panelCollapsed, "1");
      } else {
        sessionStorage.removeItem(CONFIG.storageKeys.panelCollapsed);
      }
    } catch (_err) {
      // Ignore storage access errors in restricted contexts
    }
  }

  function markFleetDiscountActive(active) {
    try {
      if (active) {
        sessionStorage.setItem(CONFIG.storageKeys.fleetDiscountActiveOnCart, "1");
      } else {
        sessionStorage.removeItem(CONFIG.storageKeys.fleetDiscountActiveOnCart);
      }
    } catch (_err) {
      // Ignore storage access errors in restricted contexts
    }
  }

  function isFleetDiscountMarkedActive() {
    try {
      return sessionStorage.getItem(CONFIG.storageKeys.fleetDiscountActiveOnCart) === "1";
    } catch (_err) {
      return false;
    }
  }

  function clearFleetDiscountActiveFlag() {
    markFleetDiscountActive(false);
  }

  function syncAttachedFleetSessionFlag(isFleetCustomer) {
    try {
      if (isFleetCustomer) {
        sessionStorage.setItem(CONFIG.storageKeys.attachedFleetCustomer, "1");
      } else {
        sessionStorage.removeItem(CONFIG.storageKeys.attachedFleetCustomer);
      }
    } catch (_err) {
      // Ignore storage access errors in restricted contexts
    }
  }

  function handleCrossPageAutomations() {
    const discountSelect = document.getElementById("transaction_discount_select");
    if (discountSelect) {
      let targetDiscountId = null;
      if (consumeFreshSessionAction(CONFIG.storageKeys.autoApplyFleetDiscount)) {
        targetDiscountId = CONFIG.locationRules.fleetWriteoffDiscountId;
        markFleetDiscountActive(true);
      } else if (consumeFreshSessionAction(CONFIG.storageKeys.autoClearFleetDiscount)) {
        targetDiscountId = CONFIG.locationRules.clearAllDiscountsId;
        markFleetDiscountActive(false);
      }

      if (targetDiscountId !== null) {
        Array.from(discountSelect.options || []).forEach((opt) => {
          if (opt.value === targetDiscountId) {
            opt.disabled = false;
            opt.hidden = false;
          }
        });
        discountSelect.value = targetDiscountId;
        discountSelect.dispatchEvent(new Event("change", { bubbles: true }));
        const applyBtn =
          document.querySelector('button[data-dd-action-name="discount_listing.apply_discount"]') ||
          (discountSelect.closest("form")
            ? discountSelect.closest("form").querySelector('button[type="submit"], input[type="submit"]')
            : null);
        if (applyBtn) {
          applyBtn.click();
        }
      }
      return "discount_page";
    }

    const finishBtn = Array.from(
      document.querySelectorAll("button, input[type='submit'], input[type='button'], a.button")
    ).find((el) => {
      const txt = (el.textContent || el.value || "").trim().toLowerCase();
      const idStr = ((el.id || "") + " " + (el.getAttribute("data-dd-action-name") || "")).toLowerCase();
      return (
        txt === "finish sale" ||
        txt === "complete sale" ||
        idStr.includes("finish_sale") ||
        idStr.includes("finishsale")
      );
    });

    if (finishBtn && !finishBtn.disabled) {
      if (consumeFreshSessionAction(CONFIG.storageKeys.autoFinishZeroSale) && isPaymentScreenZeroBalance()) {
        markFleetDiscountActive(false);
        finishBtn.click();
        return "completed_zero_sale";
      }
    }

    return null;
  }

  function navigateToDiscountScreenWithToken(storageKey) {
    setExpiringSessionAction(storageKey);
    const discountBtn = document.getElementById("discountButton");
    if (discountBtn) {
      discountBtn.click();
    } else {
      env.navigateTo("register.php?form_name=disp_trans_discount");
    }
  }

  /**
   * Submits a transaction-wide discount (`"19"` for `Shop / Fleet Use - 100%` or `"0"` for `None / Clear All`)
   * in the background via same-origin `fetch` (`GET register.php?form_name=disp_trans_discount` -> `POST` form)
   * and refreshes `register.php` via `location.replace("register.php")` without flashing the Apply Discount screen.
   */
  function submitTransactionDiscountInBackground(targetId, fallbackStorageKey, onBeforeFinish) {
    const discountUrl = "register.php?form_name=disp_trans_discount";
    if (!isLiveRegisterPhpPath() || typeof DOMParser === "undefined" || typeof env.fetchRequest !== "function") {
      if (typeof onBeforeFinish === "function") onBeforeFinish();
      navigateToDiscountScreenWithToken(fallbackStorageKey);
      return Promise.resolve({ mode: "fallback" });
    }

    return Promise.resolve()
      .then(() =>
        env.fetchRequest(discountUrl, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store"
        })
      )
      .then((getRes) => {
        if (!getRes || !getRes.ok) {
          throw new Error("Discount form GET failed");
        }
        return getRes.text();
      })
      .then((htmlText) => {
        const doc = new DOMParser().parseFromString(String(htmlText || ""), "text/html");
        const selectEl = doc.getElementById("transaction_discount_select");
        if (!selectEl) {
          throw new Error("Missing #transaction_discount_select in discount HTML");
        }
        const hasTargetOpt = Array.from(selectEl.options || []).some((opt) => opt.value === targetId);
        if (!hasTargetOpt) {
          throw new Error("Target discount option missing");
        }
        const form = selectEl.form || selectEl.closest("form");
        if (!form) {
          throw new Error("Missing enclosing discount <form>");
        }

        const params = new URLSearchParams();
        Array.from(form.querySelectorAll("input, select, textarea")).forEach((el) => {
          if (el.disabled || !el.name) return;
          const tag = el.tagName.toUpperCase();
          const type = (el.getAttribute("type") || "").toLowerCase();
          if (el === selectEl || el.id === "transaction_discount_select" || el.name === "transaction_discount_select") {
            params.append(el.name, targetId);
            return;
          }
          if (tag === "SELECT") {
            params.append(el.name, el.value || "");
            return;
          }
          if (type === "checkbox" || type === "radio") {
            if (el.checked) params.append(el.name, el.value || "on");
            return;
          }
          if (type === "submit" || type === "button" || type === "image" || type === "reset" || type === "file") {
            return;
          }
          params.append(el.name, el.value || "");
        });

        if (!params.has(selectEl.name || "transaction_discount_select")) {
          params.set(selectEl.name || "transaction_discount_select", targetId);
        }

        const applyBtn =
          form.querySelector('button[data-dd-action-name="discount_listing.apply_discount"]') ||
          form.querySelector('button[type="submit"], input[type="submit"]');
        if (applyBtn && applyBtn.name) {
          params.append(applyBtn.name, applyBtn.value || "");
        }

        const rawAction = (form.getAttribute("action") || "").trim();
        const postTarget = rawAction || discountUrl;

        return env.fetchRequest(postTarget, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params.toString()
        });
      })
      .then((postRes) => {
        if (!postRes || !postRes.ok) {
          throw new Error("Discount form POST failed");
        }
        if (typeof onBeforeFinish === "function") onBeforeFinish();
        env.replaceLocation("register.php");
        return { mode: "background_xhr" };
      })
      .catch(() => {
        if (typeof onBeforeFinish === "function") onBeforeFinish();
        navigateToDiscountScreenWithToken(fallbackStorageKey);
        return { mode: "fallback" };
      });
  }

  function applyFleetDiscountInBackground() {
    markFleetDiscountActive(true);
    return submitTransactionDiscountInBackground(
      CONFIG.locationRules.fleetWriteoffDiscountId,
      CONFIG.storageKeys.autoApplyFleetDiscount,
      () => markFleetDiscountActive(true)
    );
  }

  function clearFleetDiscountInBackground() {
    return submitTransactionDiscountInBackground(
      CONFIG.locationRules.clearAllDiscountsId,
      CONFIG.storageKeys.autoClearFleetDiscount,
      () => markFleetDiscountActive(false)
    );
  }

  function navigateToCompleteZeroDollarSale() {
    setExpiringSessionAction(CONFIG.storageKeys.autoFinishZeroSale);
    const otherPaymentsBtn = Array.from(document.querySelectorAll("button, a")).find((el) => {
      const txt = (el.textContent || "").trim().toLowerCase();
      return txt === "other payments" || txt.includes("other payment");
    });
    if (otherPaymentsBtn) {
      otherPaymentsBtn.click();
    } else {
      env.navigateTo("register.php?form_name=payment");
    }
  }

  function reloadPage() {
    env.reloadPage();
  }

  namespace.Adapter = {
    PANEL_ROOT_ID,
    SIDEBAR_ZIP_WRAP_ID,
    SIDEBAR_ZIP_BTN_ID,
    CUSTOM_TOOLTIP_ID,
    safeRun,
    isSelfMutationBatch,
    isNorthCountyActiveShop,
    repairAjaxFormActions,
    filterLocationSpecificTaxDiscounts,
    syncLegacyButtonsVisibility,
    findOverlayMountTarget,
    isCustomerMissingFromSale,
    getAttachedCustomerInfo,
    attachQuickCustomer,
    addSkuToRegister,
    applyPendingCustomPriceToEditRow,
    sanitizeCartAndLineEditors,
    getCartSummary,
    isOtherPaymentsElement,
    isRegisterPaymentElement,
    findRegisterPaymentElements,
    handleCrossPageAutomations,
    isFleetDiscountMarkedActive,
    clearFleetDiscountActiveFlag,
    syncAttachedFleetSessionFlag,
    applyFleetDiscountInBackground,
    clearFleetDiscountInBackground,
    navigateToCompleteZeroDollarSale,
    readOperatingMode,
    onOperatingModeChanged,
    reloadPage,
    readCollapsedState,
    writeCollapsedState
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
