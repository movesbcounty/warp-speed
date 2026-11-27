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
    "select zip"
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
   */
  function addMerchantOsItemById(itemId, qty) {
    const idStr = String(itemId || "").trim();
    const qtyStr = String(qty || "").trim();
    if (!/^\d+$/.test(idStr) || !/^\d+$/.test(qtyStr)) return false;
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
   * Hides the Santa Maria exact-tax discount (ID 20) in South County shops and hides the
   * Santa Barbara exact-tax discount (ID 13) in Santa Maria across discount `<select>` menus.
   * Sets `disabled` alongside `hidden` so Windows Chrome arrow-key navigation skips hidden options.
   */
  function filterLocationSpecificTaxDiscounts() {
    const isNorth = isNorthCountyActiveShop();
    const sbRule = CONFIG.locationRules.southCountyTaxDiscount;
    const smRule = CONFIG.locationRules.northCountyTaxDiscount;

    document.querySelectorAll("select").forEach((sel) => {
      if (sel.closest(`#${PANEL_ROOT_ID}`)) return;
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
   * Resolves the DOM insertion target `{ parent, beforeNode, usedFallback }` for `#bici-quick-tile-root`.
   * In Safe Mode (`allowBodyFallback = true`), if Lightspeed renamed or removed `#add_search_item_text`,
   * gracefully falls back to the top of the main register container so the 7-tile launcher still renders.
   */
  function findOverlayMountTarget(allowBodyFallback) {
    const { input } = findRegisterSearchControls();
    if (input) {
      const navBar = input.closest("nav, .register-nav, div") || input.parentElement;
      if (navBar && navBar.parentElement) {
        return { parent: navBar.parentElement, beforeNode: navBar, usedFallback: false };
      }
    }
    if (!allowBodyFallback || !document.body) return null;
    if (document.getElementById("transaction_discount_select")) return null;
    const host =
      document.querySelector("#register, main, #content, .register-wrapper") || document.body;
    return { parent: host, beforeNode: host.firstElementChild || null, usedFallback: true };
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

  /**
   * Shared helper to populate a Lightspeed search input (`Item` or `Search Customers`)
   * and trigger Lightspeed's native search button or Enter handler.
   */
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
    const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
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
   * When a customer is attached to the sale, inspects Lightspeed's customer display area
   * (`WALK-IN ZIP 93101 ANONYMOUS ZIP`) to extract the 5-digit Walk-In ZIP, or returns `""`
   * if a named customer is attached instead.
   */
  function getAttachedWalkInZip() {
    const candidateSelectors = [
      "#customerInfo",
      "#register_customer",
      ".customer-info",
      ".customer-name",
      "#mock-cust-bar"
    ];
    for (const sel of candidateSelectors) {
      const el = document.querySelector(sel);
      if (el && !el.closest(`#${PANEL_ROOT_ID}`)) {
        const zip = Core.extractWalkInZipFromCustomerText(el.textContent || "");
        if (zip) return zip;
      }
    }
    return Core.extractWalkInZipFromCustomerText(getVisiblePageText().slice(0, 1600));
  }

  function attachWalkInZipCustomer(zip, bypassInputCheck) {
    const mappedCustomerId = DERIVED.zipToCustomerId ? DERIVED.zipToCustomerId[zip] : null;
    const isLiveRegisterPhp =
      typeof window !== "undefined" &&
      window.location &&
      /\/register\.php$/i.test(window.location.pathname || "");

    if (bypassInputCheck && mappedCustomerId) {
      if (typeof window !== "undefined" && typeof window.__BICI_MOCK_DIRECT_CUSTOMER === "function") {
        window.__BICI_MOCK_DIRECT_CUSTOMER(mappedCustomerId, zip);
        return { ok: true, method: "direct_select_customer", customerId: mappedCustomerId };
      }
      if (isLiveRegisterPhp) {
        const targetUrl = `register.php?form_name=select_customer&customer_id=${encodeURIComponent(mappedCustomerId)}`;
        window.location.href = targetUrl;
        return { ok: true, method: "direct_select_customer", customerId: mappedCustomerId };
      }
    }

    const { input, searchBtn } = findCustomerSearchControls();
    if (!input || !isElementRendered(input)) {
      return { ok: false, reason: "already_attached" };
    }

    if (mappedCustomerId && isLiveRegisterPhp) {
      const targetUrl = `register.php?form_name=select_customer&customer_id=${encodeURIComponent(mappedCustomerId)}`;
      window.location.href = targetUrl;
      return { ok: true, method: "direct_select_customer", customerId: mappedCustomerId };
    }

    const query = CONFIG.zipCapture.customerSearchPrefix + zip;
    submitLightspeedSearchInput(input, searchBtn, query);
    return { ok: true, method: "customer_search", query };
  }

  function hasMerchantOsRegisterBridge() {
    const registerSearchBtn = document.getElementById("registerItemSearch");
    if (
      registerSearchBtn &&
      (registerSearchBtn.getAttribute("onclick") || "").includes("merchantos.register")
    ) {
      return true;
    }
    if (typeof window !== "undefined") {
      if (window.__BICI_FORCE_MERCHANTOS_BRIDGE === true) return true;
      if (window.location && /\/register\.php$/i.test(window.location.pathname || "")) return true;
    }
    return false;
  }

  /**
   * Adds a catalog SKU to the register:
   *   - Fixed-price mapped SKUs use single-call `addMultipleUserItems(itemId, qty)`.
   *   - `$0.00` price-prompt SKUs (where Lightspeed opens `tr.edit_row` on search) and unmapped Tile 5 SKUs
   *     use Lightspeed's native `#add_search_item_text` search flow (`qty` is always 1 on this path),
   *     falling back to `addMultipleUserItems` if `#add_search_item_text` is missing in Safe Mode.
   */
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
      scope.querySelector('button[onclick*="submitInlineEditLine"]') ||
      Array.from(
        scope.querySelectorAll("button, input[type='submit'], input[type='button'], a.button")
      ).find((b) => {
        const t = (b.textContent || b.value || "").trim().toLowerCase();
        return t === "save" || t === "done" || t === "ok";
      }) ||
      null
    );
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

  function canSafelyHideFieldWrapper(wrapper, hidePrice, hideQty) {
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
      !hideQty &&
      (wrapperText.includes("qty") ||
        wrapperText.includes("quantity") ||
        wrapper.querySelector("input[name*='qty'], input[name*='quantity']"))
    ) {
      return false;
    }
    if (
      !hidePrice &&
      (wrapperText.includes("price") ||
        wrapperText.includes("discount") ||
        wrapper.querySelector("input[name*='price'], select[name*='discount'], input[name*='discount']"))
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
   *   - Strips legacy `(10 Min Min)` / `(10m)` / `(15m)` suffixes from item descriptions.
   *   - Wires item description links so clicking an already-expanded row saves & collapses it.
   *   - Hides `Employee` across ALL expanded cart rows via CSS `display: none` (preserving default `employee_id` on save).
   *   - Hides `Tax` & `Tax Class` on Tiles 1–7, plus `Price` & `Discount` on Tiles 6 & 7.
   *   - Injects live duration badges (`× 10m = 30 mins`) next to Qty inputs on timed items.
   */
  function sanitizeCartAndLineEditors(onCollapseClickResetPending) {
    const tables = getRegisterCartTables();
    tables.forEach((table) => {
      table.querySelectorAll("a, span, td").forEach((el) => {
        if (el.children.length === 0 && el.textContent) {
          if (el.textContent.includes("(10 Min Min)")) {
            el.textContent = el.textContent.replace("(10 Min Min)", "(10 Min)");
          }
          if (el.textContent.includes("Fleet Maint -") && /\((?:10m|15m)\)/.test(el.textContent)) {
            el.textContent = el.textContent.replace(/\s*\((?:10m|15m)\)/g, "");
          }
        }
      });

      const rows = Array.from(table.querySelectorAll("tr"));
      const pairedEditRows = new Set();
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (pairedEditRows.has(row)) {
          continue;
        }
        const rowText = (row.textContent || "").toLowerCase();
        const hideTax = DERIVED.hideTaxDescriptions.some((desc) => rowText.includes(desc));
        const hidePrice = DERIVED.hidePriceDescriptions.some((desc) => rowText.includes(desc));
        const hideQty = DERIVED.hideQtyDescriptions.some((desc) => rowText.includes(desc));
        const timedSpec = DERIVED.timedSpecsByDesc.find((spec) => rowText.includes(spec.match));
        const isExpandedEditRow =
          row.classList.contains("edit_row") ||
          Boolean(
            row.querySelector(
              ".line-edit, [onclick*='InlineEditLine'], select[name*='employee'], select[id*='employee'], input[name*='edit_item']"
            )
          );

        // Wire description link toggle-to-collapse once per link
        const descLinks = Array.from(row.querySelectorAll("a")).filter(
          (a) => (a.textContent || "").trim().length > 2
        );
        descLinks.forEach((descLink) => {
          if (!descLink.dataset.biciCollapseWired) {
            descLink.dataset.biciCollapseWired = "1";
            descLink.title = "Click to expand or collapse item details";
            descLink.addEventListener(
              "click",
              (e) => {
                if (typeof onCollapseClickResetPending === "function") {
                  onCollapseClickResetPending();
                }
                const nextRow = row.nextElementSibling;
                const searchScope =
                  nextRow &&
                  (nextRow.classList.contains("edit_row") ||
                    (nextRow.textContent || "").toLowerCase().includes("employee") ||
                    Boolean(nextRow.querySelector(".line-edit, [onclick*='InlineEditLine']")))
                    ? nextRow
                    : row;
                const saveBtn = findCartRowSaveButton(searchScope);
                const hasExpandedControls =
                  searchScope.querySelectorAll("select").length > 0 || Boolean(saveBtn);
                if (hasExpandedControls && saveBtn) {
                  e.preventDefault();
                  e.stopPropagation();
                  saveBtn.click();
                } else if (hasExpandedControls) {
                  const firstInput = searchScope.querySelector(`input:not(.${HIDDEN_FIELD_CLASS})`);
                  if (firstInput) {
                    e.preventDefault();
                    e.stopPropagation();
                    dispatchEnterKeySequence(firstInput);
                  }
                }
              },
              true
            );
          }
        });

        if (!hideTax && !hidePrice && !hideQty && !timedSpec && !isExpandedEditRow) {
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
            DERIVED.newPartsDescriptions.some((desc) => nextText.includes(desc)) ||
            DERIVED.zeroDollarDescriptions.some((desc) => nextText.includes(desc));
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

        const baseMode = `${hideTax ? 1 : 0}${hidePrice ? 1 : 0}${hideQty ? 1 : 0}`;

        candidateContainers.forEach((container) => {
          const controlCount = container.querySelectorAll("input, select").length;
          const modeSig = `${baseMode}:${controlCount}`;
          if (container.dataset.biciSanitizedMode !== modeSig) {
            container.dataset.biciSanitizedMode = modeSig;

            // 1. Hide matching field labels / wrappers
            container.querySelectorAll("label, th, td, div, span").forEach((el) => {
              if (el.children.length > 3) return;
              if (el.tagName === "TH" && el.closest("thead")) return;

              const ownText =
                el.tagName === "LABEL" || el.children.length <= 1 ? extractDirectLabelText(el) : "";
              const raw = ownText || (el.textContent || "").trim().toLowerCase().replace(/[.:]+$/, "");

              const isEmployeeLabel = raw === "employee";
              const isTaxLabel = raw === "tax" || raw === "tax class" || raw === "taxable";
              const isPriceOrDiscountLabel = raw === "price" || raw === "discount" || raw === "$";
              const isQtyLabel = raw === "qty" || raw === "quantity";
              const shouldHideLabel =
                isEmployeeLabel ||
                (hideTax && isTaxLabel) ||
                (hidePrice && isPriceOrDiscountLabel) ||
                (hideQty && isQtyLabel);

              if (shouldHideLabel) {
                const fieldGroup =
                  el.closest(".field, .form-group, .control-group, li") ||
                  (el.tagName === "LABEL" && el.parentElement && el.parentElement.children.length <= 3
                    ? el.parentElement
                    : null);
                if (fieldGroup && canSafelyHideFieldWrapper(fieldGroup, hidePrice, hideQty)) {
                  fieldGroup.classList.add(HIDDEN_FIELD_CLASS);
                } else if (canSafelyHideFieldWrapper(el, hidePrice, hideQty)) {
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

            // 2. Hide matching input/select controls (without removing or altering default values)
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

              const isPriceOrDiscountControl =
                (ident.includes("price") || ident.includes("discount")) &&
                !ident.includes("qty") &&
                !ident.includes("quantity") &&
                !ident.includes("employee");

              const isQtyControl =
                ctrl.tagName === "INPUT" &&
                !isPriceOrDiscountControl &&
                (ident.includes("qty") ||
                  ident.includes("quantity") ||
                  prevLabelText === "qty" ||
                  prevLabelText === "quantity" ||
                  parentLabelOwnText === "qty" ||
                  parentLabelOwnText === "quantity");

              if (
                isEmployeeControl ||
                (hideTax && isTaxControl) ||
                (hidePrice && isPriceOrDiscountControl) ||
                (hideQty && isQtyControl)
              ) {
                ctrl.classList.add(HIDDEN_FIELD_CLASS);
                if (
                  ctrl.previousElementSibling &&
                  ctrl.previousElementSibling.tagName === "LABEL" &&
                  (isEmployeeControl || (hideQty && isQtyControl))
                ) {
                  ctrl.previousElementSibling.classList.add(HIDDEN_FIELD_CLASS);
                }
                const parentWrapper =
                  ctrl.closest("label, .field, .form-group, .select-wrapper") || ctrl.parentElement;
                if (parentWrapper && canSafelyHideFieldWrapper(parentWrapper, hidePrice, hideQty)) {
                  parentWrapper.classList.add(HIDDEN_FIELD_CLASS);
                } else if (ctrl.parentElement) {
                  // Non-destructively hide standalone "$" or "Qty." prefix nodes adjacent to hidden inputs in shared containers
                  Array.from(ctrl.parentElement.childNodes).forEach((node) => {
                    const txt = node.textContent || "";
                    const isIsolatedDollar = hidePrice && isPriceOrDiscountControl && /^\s*\$\s*$/.test(txt);
                    const isIsolatedQty = hideQty && isQtyControl && /^\s*qty\.?:?\s*$/i.test(txt);
                    if (!isIsolatedDollar && !isIsolatedQty) return;
                    if (node.nodeType === 3 && node.parentNode) {
                      const wrapSpan = document.createElement("span");
                      wrapSpan.className = HIDDEN_FIELD_CLASS;
                      node.parentNode.replaceChild(wrapSpan, node);
                      wrapSpan.appendChild(node);
                    } else if (node.nodeType === 1 && node.children.length === 0) {
                      node.classList.add(HIDDEN_FIELD_CLASS);
                    }
                  });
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

    tables.forEach((t) => {
      Array.from(t.querySelectorAll("tr")).forEach((tr) => {
        if (tr.closest("thead, tfoot")) return;
        if (tr.classList.contains("edit_row")) return;
        const isLightspeedLineRow =
          tr.classList.contains("popdisplay_line") ||
          tr.getAttribute("data-automation") === "saleLineItem" ||
          /^line_\d+_3$/i.test(tr.id || "") ||
          Boolean(
            tr.querySelector('a[data-automation="saleLineItemDescriptionLink"], a[data-automation="trashBinButton"]')
          );
        if (isLightspeedLineRow) {
          itemRows.push(tr);
          return;
        }
        const tds = tr.querySelectorAll("td");
        const txt = (tr.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
        if (
          tds.length >= 3 &&
          txt.length > 0 &&
          !txt.includes("apply discount") &&
          !txt.includes("set tax") &&
          !txt.includes("show notes") &&
          !/^(subtotal|fees|discounts|tax|total)\b/.test(txt)
        ) {
          itemRows.push(tr);
        }
      });
    });

    const hasFleetItem = itemRows.some((tr) => {
      const rowTxt = (tr.textContent || "").toLowerCase();
      return DERIVED.fleetDescriptions.some((desc) => rowTxt.includes(desc));
    });
    const hasSafetyItem = itemRows.some((tr) => {
      const rowTxt = (tr.textContent || "").toLowerCase();
      return DERIVED.safetyDescriptions.some((desc) => rowTxt.includes(desc));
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
      itemCount: itemRows.length,
      hasFleetItem,
      hasSafetyItem,
      hasFleetIncompatibleItem,
      unpricedPromptItemName,
      currentTotal
    };
  }

  function isRegisterPaymentElement(btn) {
    if (!btn) return false;
    if (btn.id === SIDEBAR_ZIP_BTN_ID || btn.closest(`#${PANEL_ROOT_ID}`)) return false;
    const { input } = findRegisterSearchControls();
    if (!input) return false;

    const rawText = (btn.textContent || btn.value || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (PAYMENT_EXCLUDED_BUTTON_TEXTS.includes(rawText)) return false;

    const id = (btn.id || "").toLowerCase();
    const autoAttr = (btn.getAttribute("data-automation") || "").toLowerCase();
    const onclickAttr = (btn.getAttribute("onclick") || "").toLowerCase();
    const hrefAttr = (btn.getAttribute("href") || "").toLowerCase();

    if (
      id === "paymentbutton" ||
      id === "cardpaymentbutton" ||
      id === "otherpaymentsbutton" ||
      autoAttr === "paymentbutton" ||
      autoAttr.includes("payment") ||
      onclickAttr.includes("form_name=payment") ||
      hrefAttr.includes("form_name=payment")
    ) {
      return true;
    }

    return (
      /^card(?:\s+\d+\s+items?)?$/i.test(rawText) ||
      /^other payments?$/i.test(rawText) ||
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

  function getVisiblePageText() {
    if (!document.body) return "";
    if (typeof document.body.innerText === "string" && document.body.innerText.trim().length > 0) {
      return document.body.innerText;
    }
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll("script, style, noscript, template").forEach((el) => el.remove());
    return clone.textContent || "";
  }

  /**
   * Safety check on Lightspeed's Payment page before auto-clicking `Finish Sale`:
   * verifies that no positive dollar `Total` / `Balance` / `Amount Due` is visible on screen
   * (using `\b` word boundaries so `Subtotal $5.98` on a 100%-discounted Fleet checkout is ignored).
   */
  function isPaymentScreenZeroBalance() {
    return !Core.hasPositivePaymentBalance(
      getVisiblePageText(),
      CONFIG.limitsAndTiming.zeroDollarEpsilon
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

  /**
   * Reads the persistent operating mode (`"full"` | `"safe"` | `"off"`) from `chrome.storage.local`,
   * with a synchronous fallback to `window.__BICI_OPERATING_MODE_OVERRIDE` / `localStorage` for standalone tests.
   */
  function readOperatingMode(callback) {
    const key = CONFIG.storageKeys.operatingMode;
    if (typeof window !== "undefined" && window.__BICI_OPERATING_MODE_OVERRIDE) {
      callback(Core.normalizeOperatingMode(window.__BICI_OPERATING_MODE_OVERRIDE));
      return;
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

  /**
   * Listens for live mode changes from the Chrome Toolbar Popup (`popup.html`) so open
   * `register.php` tabs automatically reload into a clean DOM under the newly selected mode.
   */
  function onOperatingModeChanged(onNewMode) {
    const key = CONFIG.storageKeys.operatingMode;
    if (
      typeof chrome !== "undefined" &&
      chrome &&
      chrome.storage &&
      chrome.storage.onChanged &&
      typeof chrome.storage.onChanged.addListener === "function"
    ) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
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

  /**
   * Executes pending 1-click cross-page automations ONLY when their 8-second TTL token is fresh:
   *   1. On `disp_trans_discount`: selects Discount ID 19 (`Shop / Fleet Use - 100%`) and clicks Apply.
   *   2. On `form_name=payment`: verifies `$0.00` balance due and clicks `Finish Sale`.
   * Returns `"discount_page"` if currently on the discount page, `"completed_zero_sale"` if Finish Sale fired, or `null`.
   */
  function handleCrossPageAutomations() {
    const discountSelect = document.getElementById("transaction_discount_select");
    if (discountSelect) {
      if (consumeFreshSessionAction(CONFIG.storageKeys.autoApplyFleetDiscount)) {
        discountSelect.value = CONFIG.locationRules.fleetWriteoffDiscountId;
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
        finishBtn.click();
        return "completed_zero_sale";
      }
    }

    return null;
  }

  function navigateToFleetDiscountScreen() {
    setExpiringSessionAction(CONFIG.storageKeys.autoApplyFleetDiscount);
    const discountBtn = document.getElementById("discountButton");
    if (discountBtn) {
      discountBtn.click();
    } else {
      window.location.href = "register.php?form_name=disp_trans_discount";
    }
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
      window.location.href = "register.php?form_name=payment";
    }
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
    getAttachedWalkInZip,
    attachWalkInZipCustomer,
    addSkuToRegister,
    applyPendingCustomPriceToEditRow,
    sanitizeCartAndLineEditors,
    getCartSummary,
    isRegisterPaymentElement,
    findRegisterPaymentElements,
    handleCrossPageAutomations,
    navigateToFleetDiscountScreen,
    navigateToCompleteZeroDollarSale,
    readOperatingMode,
    onOperatingModeChanged,
    readCollapsedState,
    writeCollapsedState
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
