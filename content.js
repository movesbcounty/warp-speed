/**
 * Bici Centro — MOVE Warp-Speed Register Content Script (Lightspeed Retail R-Series)
 * Injects the 7-Tile Register directly above the Lightspeed Register item bar
 * and drives native `#register_item_search` via verified Lightspeed System IDs.
 */

(function () {
  "use strict";

  if (document.getElementById("bici-quick-tile-root")) return;

  // Every button is wired to its exact, live Lightspeed Retail (R-Series) System ID
  // created and verified on Nov 17, 2026 (210000008162 through 210000008183 + top existing retail SKUs).
  const SUBMENUS = {
    labor: {
      title: "Service & Repair Labor (10-Min Blocks: $60/hr Acoustic · $90/hr E-Bike — No Tax)",
      theme: "bici-theme-blue",
      items: [
        { name: "Acoustic Bike Labor — 10 Min ($60/hr)", baseName: "Acoustic Bike Labor", rateSuffix: "($60/hr)", unitPrice: 10, price: "$10.00", tax: "No Tax", code: "210000008163", sku: "SVC-ACOUSTIC-10M", timed: true },
        { name: "E-Bike / Cargo Bike Labor — 10 Min ($90/hr)", baseName: "E-Bike / Cargo Bike Labor", rateSuffix: "($90/hr)", unitPrice: 15, price: "$15.00", tax: "No Tax", code: "210000008166", sku: "SVC-EBIKE-10M", timed: true },
        { name: "Flat Fix Labor", price: "$15.00", tax: "No Tax", code: "210000008164", sku: "SVC-FLAT-FIX", timed: false },
        { name: "Custom Repair Labor (Enter $ Amount)", price: "Prompt", tax: "No Tax", code: "210000008199", sku: "SVC-CUSTOM-LABOR", timed: false, promptPrice: true, lsMatch: "labor - custom repair amount", presets: [5, 10, 15, 20, 25, 35, 50, 75] }
      ]
    },
    diy: {
      title: "DIY Stand Time (30-Min Blocks @ $10/hr) & Donations (No Tax)",
      theme: "bici-theme-green",
      items: [
        { name: "DIY Stand Time — 30 Min ($10/hr)", baseName: "DIY Stand Time", rateSuffix: "($10/hr)", unitPrice: 5, price: "$5.00", tax: "No Tax", code: "210000008168", sku: "DIY-STAND-30M", timed: true },
        { name: "Cash / Register Donation — $5.00 Block", price: "$5.00", tax: "No Tax", code: "210000008197", sku: "DONATION-5", timed: false },
        { name: "Cash / Register Donation — Custom $ Amount", price: "Prompt", tax: "No Tax", code: "210000008196", sku: "DONATION-CUSTOM", timed: false, promptPrice: true, lsMatch: "cash / register donation (custom amount)", presets: [1, 2, 5, 10, 15, 20, 25, 50] }
      ]
    },
    bikes: {
      title: "Used & Refurbished Bikes (Taxable)",
      theme: "bici-theme-amber",
      items: [
        { name: "Refurbished Adult Bike (Custom Price)", price: "Prompt", tax: "Taxable", code: "210000008169", sku: "BIKE-USED-ADULT", promptPrice: true, lsMatch: "used bike - refurbished adult", presets: [100, 125, 150, 175, 200, 225, 250, 275, 300, 350] },
        { name: "Refurbished Youth Bike (Custom Price)", price: "Prompt", tax: "Taxable", code: "210000008170", sku: "BIKE-USED-YOUTH", promptPrice: true, lsMatch: "used bike - refurbished youth", presets: [35, 40, 50, 60, 75, 100, 125, 150] },
        { name: "As-Is Project Bike (Custom Price)", price: "Prompt", tax: "Taxable", code: "210000008171", sku: "BIKE-AS-IS", promptPrice: true, lsMatch: "used bike - as-is project", presets: [25, 40, 50, 75, 100, 125, 150, 200] }
      ]
    },
    usedParts: {
      title: "Used Parts (Taxable)",
      theme: "bici-theme-purple",
      items: [
        { name: "Used Wheels, Tires & Tubes", price: "Prompt", tax: "Taxable", code: "210000008172", sku: "USED-WHEELS-TIRES", promptPrice: true, lsMatch: "used part - wheels, tires & tubes", presets: [5, 10, 15, 20, 25, 30, 40, 50] },
        { name: "Used Drivetrain & Brakes", price: "Prompt", tax: "Taxable", code: "210000008173", sku: "USED-DRIVETRAIN-BRAKES", promptPrice: true, lsMatch: "used part - drivetrain & brakes", presets: [5, 8, 10, 12, 15, 20, 25, 30] },
        { name: "Used Cockpit & Seating", price: "Prompt", tax: "Taxable", code: "210000008174", sku: "USED-COCKPIT-SEATING", promptPrice: true, lsMatch: "used part - cockpit & seating", presets: [5, 10, 15, 20, 25, 30, 40] },
        { name: "Used Frames & Forks", price: "Prompt", tax: "Taxable", code: "210000008175", sku: "USED-FRAMES-FORKS", promptPrice: true, lsMatch: "used part - frames & forks", presets: [10, 15, 20, 35, 40, 50, 75, 100] },
        { name: "Small / Bin Hardware", price: "Prompt", tax: "Taxable", code: "210000008176", sku: "USED-SMALL-BIN", promptPrice: true, lsMatch: "used part - small / bin hardware", presets: [1, 2, 3, 5, 8, 10, 15, 20] }
      ]
    },
    newParts: {
      title: "Quick Unboxed New Parts (Taxable)",
      theme: "bici-theme-indigo",
      items: [
        { name: "New Tube 26x1.95-2.125 Schrader", price: "$5.98", tax: "Taxable", code: "210000000183", sku: "Tube 26 SV" },
        { name: "New Tube 700x35-40 Schrader", price: "$5.98", tax: "Taxable", code: "210000005101", sku: "Tube 700 SV" },
        { name: "Park VP-1 Vulcanized Patch Kit", price: "$4.00", tax: "Taxable", code: "210000000799", sku: "VP-1" },
        { name: "Sunlite Standard U-Lock 4x7.75", price: "$25.00", tax: "Taxable", code: "210000000108", sku: "U-Lock" },
        { name: "Retail SBBike Lights Front/Rear Pair", price: "$10.00", tax: "Taxable", code: "210000000736", sku: "Retail Lights" },
        { name: "Shift Cable (Standard)", price: "$3.75", tax: "Taxable", code: "210000000013", sku: "Shift Cable" },
        { name: "Brake Housing (per ft)", price: "$3.00", tax: "Taxable", code: "210000000745", sku: "Brake Housing" }
      ]
    },
    safety: {
      title: "Free Community Safety Gear Distribution ($0.00 — No Tax)",
      theme: "bici-theme-teal",
      items: [
        { name: "Free Safety Light Set (Community Dist.)", price: "$0.00", tax: "No Tax", code: "210000008177", sku: "DIST-SAFETY-LIGHTS" },
        { name: "Free Safety Helmet (Community Dist.)", price: "$0.00", tax: "No Tax", code: "210000008178", sku: "DIST-SAFETY-HELMET" }
      ]
    },
    bench: {
      title: "Internal Bench & Fleet Work Log ($0.00 — 10-Min Blocks — No Tax)",
      theme: "bici-theme-slate",
      items: [
        { name: "Floor Bike Refurbishment (10m Block)", baseName: "Floor Bike Refurbishment", unitPrice: 0, price: "$0.00", tax: "No Tax", code: "210000008179", sku: "BENCH-FLOOR-REFURB-10M", timed: true },
        { name: "Fleet Maint — Education South County (10m)", baseName: "Fleet Maint — Education South County", unitPrice: 0, price: "$0.00", tax: "No Tax", code: "210000008180", sku: "FLEET-EDU-SOUTH-10M", timed: true },
        { name: "Fleet Maint — Education North County (10m)", baseName: "Fleet Maint — Education North County", unitPrice: 0, price: "$0.00", tax: "No Tax", code: "210000008181", sku: "FLEET-EDU-NORTH-10M", timed: true },
        { name: "Fleet Maint — Education SYV (10m)", baseName: "Fleet Maint — Education SYV", unitPrice: 0, price: "$0.00", tax: "No Tax", code: "210000008182", sku: "FLEET-EDU-SYV-10M", timed: true },
        { name: "Fleet Maint — CWA Trishaw Fleet (10m)", baseName: "Fleet Maint — CWA Trishaw Fleet", unitPrice: 0, price: "$0.00", tax: "No Tax", code: "210000008183", sku: "FLEET-CWA-TRISHAW-10M", timed: true },
        { name: "Fleet Maint — Bike Valet & Events (10m)", baseName: "Fleet Maint — Bike Valet & Events", unitPrice: 0, price: "$0.00", tax: "No Tax", code: "210000008200", sku: "FLEET-BIKE-VALET-10M", timed: true }
      ]
    }
  };

  let activeMenu = null;
  let activePromptItem = null;
  let pendingCustomPrice = null;
  let pendingAutoCollapseZeroRow = null;
  let suppressAutoExpandExpiresAt = 0;
  let suppressTimerId = null;
  let processingPendingEditRow = false;
  let isCollapsed = false;
  let laborBlockMultiplier = 1;
  let diyBlockMultiplier = 1;
  let benchBlockMultiplier = 1;
  let autoDiscountInFlight = false;
  let lastAutoDiscountSig = "";
  let observerRafPending = false;
  let pendingFlipOpen = null;
  let pendingFlipClose = null;

  let manualTrackerInstalled = false;
  let cachedEmployeeId = "";
  let employeeIdFetchStarted = false;

  function resolveSessionEmployeeId() {
    if (cachedEmployeeId) return cachedEmployeeId;
    if (typeof document.querySelector === "function") {
      const domEmpSelect = document.querySelector('select[name="employee_id"]');
      if (domEmpSelect && domEmpSelect.value) {
        cachedEmployeeId = String(domEmpSelect.value).trim();
        return cachedEmployeeId;
      }
    }
    return "";
  }

  function preloadSessionEmployeeId() {
    if (employeeIdFetchStarted) return;
    if (
      typeof fetch !== "function" ||
      typeof window === "undefined" ||
      !window.location ||
      !/^https?:$/.test(window.location.protocol)
    ) {
      return;
    }
    employeeIdFetchStarted = true;
    fetch("/API/Session.json", { credentials: "same-origin" })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        const empId = data && (data.employeeID || (data.Employee && data.Employee.employeeID));
        if (empId) {
          cachedEmployeeId = String(empId).trim();
        }
      })
      .catch(() => {});
  }

  const MAIN_WORLD_INLINE_EDIT_HOOK_JS = [
    "(function(){",
    "  var reg = window.merchantos && window.merchantos.register;",
    "  if (!reg || typeof reg.inlineEditLine !== 'function') return;",
    "  var rootEl = document.documentElement;",
    "  if (reg.inlineEditLine.__biciWrapped) {",
    "    rootEl.setAttribute('data-bici-inline-hooked', '1');",
    "    return;",
    "  }",
    "  var origInlineEditLine = reg.inlineEditLine;",
    "  var wrapped = function(type, id, lineId) {",
    "    if (type !== 'transaction_line') {",
    "      return origInlineEditLine.apply(this, arguments);",
    "    }",
    "    var manualTs = parseInt(rootEl.getAttribute('data-bici-manual-expand-ts') || '0', 10) || 0;",
    "    var isManualClick = manualTs > 0 && (Date.now() - manualTs) < 900;",
    "    if (isManualClick) {",
    "      if (document.body) document.body.classList.remove('bici-suppress-auto-expand');",
    "      return origInlineEditLine.apply(this, arguments);",
    "    }",
    "    var pendingPrice = rootEl.getAttribute('data-bici-pending-price');",
    "    var rowKey = lineId || id;",
    "    var rowEl = document.getElementById('line_' + rowKey + '_3') || document.getElementById('line_' + id + '_3');",
    "    if (!pendingPrice) {",
    "      if (rowEl) rowEl.style.display = '';",
    "      if (document.body && !document.querySelector('tr.edit_row')) {",
    "        document.body.classList.remove('bici-suppress-auto-expand');",
    "      }",
    "      rootEl.setAttribute('data-bici-zero-blocked-ts', String(Date.now()));",
    "      return false;",
    "    }",
    "    if (rowEl) {",
    "      rowEl.style.display = '';",
    "      var table = rowEl.closest('table');",
    "      var headerMap = [];",
    "      if (table) {",
    "        var headRow = table.querySelector('thead tr');",
    "        if (headRow) {",
    "          var rawThs = headRow.children;",
    "          for (var h = 0; h < rawThs.length; h++) {",
    "            var span = rawThs[h].colSpan || 1;",
    "            var hTxt = (rawThs[h].textContent || '').toLowerCase();",
    "            for (var s = 0; s < span; s++) headerMap.push(hTxt);",
    "          }",
    "        }",
    "      }",
    "      var cells = rowEl.querySelectorAll('td');",
    "      var colIdx = 0;",
    "      for (var i = 0; i < cells.length; i++) {",
    "        var td = cells[i];",
    "        var thText = headerMap[colIdx] || '';",
    "        colIdx += (td.colSpan || 1);",
    "        var tdIdent = ((td.className || '') + ' ' + (td.id || '') + ' ' + (td.getAttribute('data-automation') || '')).toLowerCase();",
    "        var txt = (td.textContent || '').trim();",
    "        var isDiscountOrTax = thText.indexOf('disc') !== -1 || thText.indexOf('tax') !== -1 || tdIdent.indexOf('disc') !== -1 || tdIdent.indexOf('tax') !== -1;",
    "        var isDescCell = thText.indexOf('desc') !== -1 || !!td.querySelector('a[data-automation=\"saleLineItemDescriptionLink\"]');",
    "        if (!isDiscountOrTax && !isDescCell && !td.querySelector('input, select, button') && /^\\$?0\\.00$/.test(txt)) {",
    "          var targetNode = (td.children.length === 1 && (td.firstElementChild.textContent || '').trim() === txt) ? td.firstElementChild : td;",
    "          targetNode.textContent = '$' + pendingPrice;",
    "        }",
    "      }",
    "    }",
    "    rootEl.setAttribute('data-bici-inline-edit-in-flight', '1');",
    "    if (document.body) document.body.classList.add('bici-suppress-auto-expand');",
    "    return origInlineEditLine.apply(this, arguments);",
    "  };",
    "  wrapped.__biciWrapped = true;",
    "  reg.inlineEditLine = wrapped;",
    "  rootEl.setAttribute('data-bici-inline-hooked', '1');",
    "})();"
  ].join("\n");

  function setPendingCustomPrice(nextVal) {
    pendingCustomPrice = nextVal || null;
    if (document.documentElement && typeof document.documentElement.setAttribute === "function") {
      document.documentElement.removeAttribute("data-bici-inline-edit-in-flight");
      if (pendingCustomPrice && pendingCustomPrice.priceStr) {
        document.documentElement.setAttribute("data-bici-pending-price", pendingCustomPrice.priceStr);
      } else {
        document.documentElement.removeAttribute("data-bici-pending-price");
      }
    }
  }

  let mainWorldBridgeActive = false;

  function runMainWorldBridge(jsCode) {
    if (mainWorldBridgeActive || !document.body || typeof document.createElement !== "function") return false;
    mainWorldBridgeActive = true;
    const bridgeBtn = document.createElement("button");
    try {
      bridgeBtn.type = "button";
      bridgeBtn.className = "bici-main-world-bridge";
      bridgeBtn.style.display = "none";
      bridgeBtn.setAttribute("onclick", jsCode);
      document.body.appendChild(bridgeBtn);
      bridgeBtn.click();
    } finally {
      bridgeBtn.remove();
      mainWorldBridgeActive = false;
    }
    return true;
  }

  function ensureMainWorldInlineEditHook() {
    runMainWorldBridge(MAIN_WORLD_INLINE_EDIT_HOOK_JS);
  }

  function revealUneditedCollapsedRows() {
    if (typeof document.querySelectorAll !== "function") return;
    document
      .querySelectorAll('tr.popdisplay_line, tr[data-automation="saleLineItem"]')
      .forEach((tr) => {
        if (tr.style && tr.style.display === "none") {
          const m = /^line_(.+)_3$/.exec(tr.id || "");
          const editRow = m ? document.getElementById(`line_${m[1]}_edit`) : null;
          if (!editRow) {
            tr.style.display = "";
          }
        }
      });
  }

  function isManualCartLineTriggerTarget(target) {
    if (!target || typeof target.closest !== "function") return false;
    if (target.closest(".bici-main-world-bridge")) return false;
    if (target.closest("#bici-quick-tile-root")) return false;
    if (target.closest("tr.edit_row")) return false;
    if (
      target.closest(
        '[onclick*="inlineEditLine"], [data-automation="saleLineItemDescriptionLink"]'
      )
    ) {
      return true;
    }
    const lineRow = target.closest('tr.popdisplay_line, tr[data-automation="saleLineItem"]');
    if (lineRow && !target.closest("input, select")) return true;
    return false;
  }

  function markManualCartExpandIntent() {
    if (document.documentElement && typeof document.documentElement.setAttribute === "function") {
      document.documentElement.setAttribute("data-bici-manual-expand-ts", String(Date.now()));
    }
    setPendingCustomPrice(null);
    pendingAutoCollapseZeroRow = null;
    setSuppressAutoExpand(false);
  }

  function installManualCartInteractionTracker() {
    if (manualTrackerInstalled || typeof document.addEventListener !== "function") return;
    manualTrackerInstalled = true;
    const onPointerOrClick = (e) => {
      if (e.target && typeof e.target.closest === "function" && e.target.closest(".bici-main-world-bridge")) {
        return;
      }
      if (
        document.documentElement &&
        typeof document.documentElement.hasAttribute === "function" &&
        !document.documentElement.hasAttribute("data-bici-inline-hooked")
      ) {
        ensureMainWorldInlineEditHook();
      }
      if (isManualCartLineTriggerTarget(e.target)) {
        markManualCartExpandIntent();
      }
    };
    document.addEventListener("mousedown", onPointerOrClick, true);
    document.addEventListener("click", onPointerOrClick, true);
    document.addEventListener(
      "keydown",
      (e) => {
        if ((e.key === "Enter" || e.key === " ") && isManualCartLineTriggerTarget(e.target)) {
          markManualCartExpandIntent();
        }
      },
      true
    );
  }

  function setSuppressAutoExpand(enabled, ttlMs = 4500) {
    if (suppressTimerId) {
      clearTimeout(suppressTimerId);
      suppressTimerId = null;
    }
    if (enabled) {
      suppressAutoExpandExpiresAt = Date.now() + ttlMs;
      if (document.body) {
        document.body.classList.add("bici-suppress-auto-expand");
      }
      suppressTimerId = setTimeout(syncSuppressAutoExpandCleanup, ttlMs + 50);
    } else {
      suppressAutoExpandExpiresAt = 0;
      if (document.body) {
        document.body.classList.remove("bici-suppress-auto-expand");
      }
      revealUneditedCollapsedRows();
    }
  }

  function syncSuppressAutoExpandCleanup() {
    if (!document.body || !document.body.classList.contains("bici-suppress-auto-expand")) return;
    const now = Date.now();
    if (pendingCustomPrice && now > pendingCustomPrice.expiresAt) {
      setPendingCustomPrice(null);
    }
    if (pendingAutoCollapseZeroRow && now > pendingAutoCollapseZeroRow.expiresAt) {
      pendingAutoCollapseZeroRow = null;
    }
    if (now > suppressAutoExpandExpiresAt) {
      setSuppressAutoExpand(false);
      return;
    }
    if (!pendingCustomPrice && !pendingAutoCollapseZeroRow && !document.querySelector("tr.edit_row")) {
      setSuppressAutoExpand(false);
    }
  }

  // Detect whether the current register location is Santa Maria vs. South County (Santa Barbara / SBCC)
  function isSantaMariaActiveShop() {
    const titleLower = (document.title || "").toLowerCase();
    const topBodyLower = document.body ? (document.body.textContent || "").slice(0, 400).toLowerCase() : "";
    return titleLower.includes("santa maria") || topBodyLower.includes("santa maria");
  }

  // Filter any discount <select> dropdowns on the page (both the sale-wide #transaction_discount_select
  // and any line-item discount dropdowns) so Santa Barbara/SBCC ONLY sees "Exact Amount - Tax Discount (SB)" (ID 13, 8.47%)
  // and Santa Maria ONLY sees "Exact Amount - Tax Discount (SM)" (ID 20, 8.04%).
  function filterLocationSpecificTaxDiscounts() {
    const isSM = isSantaMariaActiveShop();
    const selects = document.querySelectorAll("select");
    selects.forEach((sel) => {
      if (sel.id === "bici-qt-zip") return;
      Array.from(sel.options || []).forEach((opt) => {
        const txt = (opt.textContent || "").toLowerCase();
        if (txt.includes("exact amount - tax discount (sb)") || opt.value === "13") {
          opt.hidden = isSM;
          opt.style.display = isSM ? "none" : "";
        } else if (txt.includes("exact amount - tax discount (sm)") || opt.value === "20") {
          opt.hidden = !isSM;
          opt.style.display = !isSM ? "none" : "";
        }
      });
    });
  }

  // Check whether the current cart has any Tile 7 (Bench & Fleet Work Log) items and whether any paid parts
  // in that cart still carry a non-zero subtotal (needing Discount ID 19: "Shop / Fleet Use - 100%").
  function checkAndApplyBenchFleetDiscount() {
    // 1. If we are currently on the disp_trans_discount page AND sessionStorage flag is set, auto-select ID 19 and submit!
    const discountSelect = document.getElementById("transaction_discount_select");
    if (discountSelect) {
      if (sessionStorage.getItem("bici_auto_apply_shop_use_19") === "1") {
        sessionStorage.removeItem("bici_auto_apply_shop_use_19");
        discountSelect.value = "19";
        discountSelect.dispatchEvent(new Event("change", { bubbles: true }));
        const applyBtn =
          document.querySelector('button[data-dd-action-name="discount_listing.apply_discount"]') ||
          discountSelect.closest("form")?.querySelector('button[type="submit"], input[type="submit"]');
        if (applyBtn) {
          applyBtn.click();
        }
      }
      return;
    }

    // 1b. If we just navigated to the Payment screen (via "Other payments") after clicking [Complete $0.00 Log Now],
    //     automatically click the "Finish Sale" button so the $0.00 log completes in 1 click!
    if (sessionStorage.getItem("bici_auto_finish_zero_sale") === "1") {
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
        sessionStorage.removeItem("bici_auto_finish_zero_sale");
        finishBtn.click();
        return;
      }
    }

    // 2. On the main register cart view, check if any Tile 7 Bench & Fleet item or Tile 6 Safety Gear item is in the cart table
    const cartRows = Array.from(document.querySelectorAll("table tr")).filter(
      (tr) => !tr.closest("#bici-quick-tile-root")
    );
    const hasBenchFleetItem = cartRows.some((tr) => {
      const rowTxt = (tr.textContent || "").toLowerCase();
      return BENCH_FLEET_DESCRIPTIONS.some((desc) => rowTxt.includes(desc));
    });
    const hasSafetyGearItem = cartRows.some((tr) => {
      const rowTxt = (tr.textContent || "").toLowerCase();
      return SAFETY_GEAR_DESCRIPTIONS.some((desc) => rowTxt.includes(desc));
    });
    const banner = document.getElementById("bici-bench-mode-banner");

    if (!hasBenchFleetItem && !hasSafetyGearItem) {
      lastAutoDiscountSig = "";
      if (banner && banner.style.display !== "none") {
        banner.style.display = "none";
      }
      return;
    }

    // Parse current Sale Subtotal / Total from the right-hand summary panel
    let currentTotal = 0;
    const totalContainers = document.querySelectorAll("complementary, .totals, #totals, table");
    totalContainers.forEach((tc) => {
      if (tc.closest("#bici-quick-tile-root")) return;
      const txt = tc.textContent || "";
      const m = txt.match(/Total\s+\$([0-9,]+\.[0-9]{2})/i);
      if (m) {
        currentTotal = parseFloat(m[1].replace(/,/g, "")) || 0;
      }
    });

    if (banner) {
      const msgSpan = banner.querySelector("#bici-bench-mode-msg");
      const zeroBtn = banner.querySelector("#bici-bench-zero-btn");
      const finishZeroBtn = banner.querySelector("#bici-bench-finish-btn");

      if (hasBenchFleetItem) {
        const desiredDisplay = isCollapsed ? "none" : "flex";
        if (banner.style.display !== desiredDisplay) {
          banner.style.display = desiredDisplay;
        }
        if (currentTotal > 0.001) {
          if (banner.classList.contains("is-zeroed")) banner.classList.remove("is-zeroed");
          const nextHtml = `🔧 <strong>BENCH &amp; FLEET LOG MODE ACTIVE:</strong> Cart has <strong>$${currentTotal.toFixed(
            2
          )}</strong> in parts — click button on right to zero out via <strong>100% Shop / Fleet Use Discount ($0.00 Due)</strong>.`;
          if (msgSpan && msgSpan.innerHTML !== nextHtml) {
            msgSpan.innerHTML = nextHtml;
          }
          if (zeroBtn && zeroBtn.style.display !== "inline-block") zeroBtn.style.display = "inline-block";
          if (finishZeroBtn && finishZeroBtn.style.display !== "none") finishZeroBtn.style.display = "none";
        } else {
          if (!banner.classList.contains("is-zeroed")) banner.classList.add("is-zeroed");
          const nextHtml = `✅ <strong>BENCH &amp; FLEET LOG MODE ACTIVE ($0.00 Total Due):</strong> Ready to record! Add any parts used, or click <strong>Complete $0.00 Log Now</strong> on the right.`;
          if (msgSpan && msgSpan.innerHTML !== nextHtml) {
            msgSpan.innerHTML = nextHtml;
          }
          if (zeroBtn && zeroBtn.style.display !== "none") zeroBtn.style.display = "none";
          if (finishZeroBtn) {
            finishZeroBtn.textContent = "✓ Complete $0.00 Log Now →";
            if (finishZeroBtn.style.display !== "inline-block") finishZeroBtn.style.display = "inline-block";
          }
        }
      } else if (hasSafetyGearItem && currentTotal <= 0.001) {
        // Tile 6 Safety Gear in cart with $0.00 Total Due (no paid items in cart) -> offer 1-click $0.00 completion!
        const desiredDisplay = isCollapsed ? "none" : "flex";
        if (banner.style.display !== desiredDisplay) {
          banner.style.display = desiredDisplay;
        }
        if (!banner.classList.contains("is-zeroed")) banner.classList.add("is-zeroed");
        const nextHtml = `✅ <strong>COMMUNITY SAFETY GEAR DISTRIBUTION ($0.00 Total Due):</strong> Select Anonymous customer ZIP above (if known), or click <strong>Complete $0.00 Distribution Now</strong> on the right.`;
        if (msgSpan && msgSpan.innerHTML !== nextHtml) {
          msgSpan.innerHTML = nextHtml;
        }
        if (zeroBtn && zeroBtn.style.display !== "none") zeroBtn.style.display = "none";
        if (finishZeroBtn) {
          finishZeroBtn.textContent = "✓ Complete $0.00 Distribution Now →";
          if (finishZeroBtn.style.display !== "inline-block") finishZeroBtn.style.display = "inline-block";
        }
      } else {
        // Tile 6 Safety Gear is in the cart alongside paid items (Total > $0.00) -> hide $0 banner so normal paid checkout proceeds
        if (banner.style.display !== "none") {
          banner.style.display = "none";
        }
      }
    }
  }

  function triggerCompleteZeroDollarSale() {
    sessionStorage.setItem("bici_auto_finish_zero_sale", "1");
    // Find Lightspeed's "Other payments" button on register.php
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

  function triggerShopFleetDiscount19() {
    if (autoDiscountInFlight) return;
    autoDiscountInFlight = true;
    sessionStorage.setItem("bici_auto_apply_shop_use_19", "1");
    const discountBtn = document.getElementById("discountButton");
    if (discountBtn) {
      discountBtn.click();
    } else {
      window.location.href = "register.php?form_name=disp_trans_discount";
    }
    setTimeout(() => {
      autoDiscountInFlight = false;
    }, 2500);
  }

  // Descriptions of always-$0.00 items split between Tile 6 (Community Safety Gear) and Tile 7 (Bench & Fleet Work Log)
  const SAFETY_GEAR_DESCRIPTIONS = [
    "safety light set - community distribution",
    "safety helmet - community distribution"
  ];

  const BENCH_FLEET_DESCRIPTIONS = [
    "bench work - floor bike refurbishment",
    "fleet maint - education south county",
    "fleet maint - education north county",
    "fleet maint - education syv",
    "fleet maint - cwa trishaw fleet",
    "fleet maint - bike valet & events",
    "fleet maint - trishaw & valet fleet"
  ];

  const TILE_5_NEW_PART_DESCRIPTIONS = [
    "tube sunlt 26x1.95-2.125",
    "tubes sunlt utilit 700x35-40",
    "tire part park vp-1",
    "lock sunlt u std",
    "sbbike lights front/rear pair",
    "shift cable",
    "brake housing /ft"
  ];

  // Tiles 1–5 items where Tax & Tax Class dropdowns are hidden in the expanded line-item editor (Price & Discount stay visible)
  const TILE_1_TO_5_HIDE_TAX_DESCRIPTIONS = [
    "labor - acoustic bike",
    "labor - e-bike / cargo bike",
    "labor - flat fix",
    "labor - custom repair amount",
    "repair",
    "diy stand time",
    "stand time (labor)",
    "cash / register donation",
    "donation",
    "used bike - refurbished adult",
    "used bike - refurbished youth",
    "used bike - as-is project",
    "used part - wheels, tires & tubes",
    "used part - drivetrain & brakes",
    "used part - cockpit & seating",
    "used part - frames & forks",
    "used part - small / bin hardware",
    ...TILE_5_NEW_PART_DESCRIPTIONS
  ];

  const ZERO_DOLLAR_LOG_DESCRIPTIONS = [...SAFETY_GEAR_DESCRIPTIONS, ...BENCH_FLEET_DESCRIPTIONS];

  // Map timed item descriptions (across Tile 1 Repair Labor [10m], Tile 2 DIY Stand Time [30m], and Tile 7 Bench & Fleet Work Log [10m])
  // to their per-unit duration in minutes so we can render a live calculated duration badge next to Qty.
  const TIMED_ITEM_MINUTES_BY_DESC = [
    { match: "labor - acoustic bike", mins: 10, unitLabel: "10m" },
    { match: "labor - e-bike / cargo bike", mins: 10, unitLabel: "10m" },
    { match: "diy stand time - 30 min", mins: 30, unitLabel: "30m" },
    { match: "diy stand time - 1 hour", mins: 60, unitLabel: "1 hr" },
    { match: "stand time (labor)", mins: 60, unitLabel: "1 hr" },
    { match: "bench work - floor bike refurbishment", mins: 10, unitLabel: "10m" },
    { match: "fleet maint - education south county", mins: 10, unitLabel: "10m" },
    { match: "fleet maint - education north county", mins: 10, unitLabel: "10m" },
    { match: "fleet maint - education syv", mins: 10, unitLabel: "10m" },
    { match: "fleet maint - cwa trishaw fleet", mins: 10, unitLabel: "10m" },
    { match: "fleet maint - bike valet & events", mins: 10, unitLabel: "10m" },
    { match: "fleet maint - trishaw & valet fleet", mins: 10, unitLabel: "10m" }
  ];

  // Format total minutes into a human-readable string (e.g., "× 15m = 45 mins", "× 15m = 1 hr (60 mins)", "× 1 hr = 2 hrs (120 mins)")
  function formatTimedItemDuration(qty, unitMins, unitLabel) {
    const blocks = Math.max(0, parseInt(qty || 0, 10) || 0);
    const totalMins = blocks * unitMins;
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

  // Clean up Lightspeed's expanded line-item editor, normalize legacy "(10 Min Min)" / "(15m)" labels,
  // allow clicking an expanded row's description link to collapse/save it, and inject live time badges:
  // - On Tile 6 & Tile 7 ($0.00 items): Hide Price, Discount, Tax, and Tax Class ("Item/Labor/Nutrition" select).
  // - On Tile 6 (Safety Gear): ALSO hide the Employee dropdown.
  // - On Tiles 1–5 (Labor, DIY/Donations, Used Bikes, Used Parts, Quick New Parts): Hide Tax and Tax Class ("Item/Labor/Nutrition" select).
  // - On ALL Timed Items (Tile 1 Labor, Tile 2 DIY Stand Time, and Tile 7 Bench & Fleet): Inject a live time-logged badge next to Qty.
  function sanitizeZeroDollarLineEditors() {
    const tables = document.querySelectorAll("table");
    tables.forEach((table) => {
      // 0. Normalize any cart description text still showing "(10 Min Min)" or Bench/Fleet "(15m)" prior to DB rename,
      //    and wire description links so clicking an already-expanded row collapses (Saves) it.
      table.querySelectorAll("a, span, td").forEach((el) => {
        if (el.children.length === 0 && el.textContent) {
          if (el.textContent.includes("(10 Min Min)")) {
            el.textContent = el.textContent.replace("(10 Min Min)", "(10 Min)");
          }
          if (
            (el.textContent.includes("Bench Work -") || el.textContent.includes("Fleet Maint -")) &&
            el.textContent.includes("(15m)")
          ) {
            el.textContent = el.textContent.replace("(15m)", "(10m)");
          }
        }
      });

      const rows = Array.from(table.querySelectorAll("tr"));
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowText = (row.innerText || "").toLowerCase();
        const isSafetyGear = SAFETY_GEAR_DESCRIPTIONS.some((desc) => rowText.includes(desc));
        const isBenchFleet = BENCH_FLEET_DESCRIPTIONS.some((desc) => rowText.includes(desc));
        const isTile1To5HideTax = TILE_1_TO_5_HIDE_TAX_DESCRIPTIONS.some((desc) => rowText.includes(desc));
        const timedSpec = TIMED_ITEM_MINUTES_BY_DESC.find((spec) => rowText.includes(spec.match));

        // Wire description link toggle-to-collapse on any cart item row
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
                const nextRow = row.nextElementSibling;
                const nextIsHiddenEditRow = Boolean(
                  nextRow &&
                    nextRow.classList.contains("edit_row") &&
                    window.getComputedStyle(nextRow).display === "none"
                );
                // Any explicit cashier click on a cart line immediately lifts auto-expand suppression
                if (isManualCartLineTriggerTarget(descLink)) {
                  markManualCartExpandIntent();
                } else {
                  setPendingCustomPrice(null);
                  pendingAutoCollapseZeroRow = null;
                  setSuppressAutoExpand(false);
                }
                if (
                  nextIsHiddenEditRow &&
                  (row.classList.contains("popdisplay_line") || row.getAttribute("data-automation") === "saleLineItem")
                ) {
                  return;
                }
                // Check if this row (or its expander sibling row) currently has visible edit inputs (other than the collapsed Qty spinbutton)
                const searchScope =
                  nextRow && (nextRow.innerText || "").toLowerCase().includes("employee") ? nextRow : row;
                const saveBtn = findCartRowSaveButton(searchScope);
                const hasExpandedControls =
                  searchScope.querySelectorAll("select").length > 0 || Boolean(saveBtn);
                if (hasExpandedControls && saveBtn) {
                  e.preventDefault();
                  e.stopPropagation();
                  saveBtn.click();
                } else if (hasExpandedControls) {
                  // Fallback: press Enter inside the first visible input in the expanded editor to trigger Lightspeed's native row save/collapse
                  const firstInput = searchScope.querySelector("input:not(.bici-hidden-zero-dollar-field)");
                  if (firstInput) {
                    e.preventDefault();
                    e.stopPropagation();
                    dispatchEnterToSaveInput(firstInput);
                  }
                }
              },
              true
            );
          }
        });

        if (!isSafetyGear && !isBenchFleet && !isTile1To5HideTax && !timedSpec) continue;

        // Inspect this row and the immediately following sibling row (Lightspeed often renders the edit form in an expander row or nested container)
        const candidateContainers = [row];
        if (rows[i + 1]) {
          const nextText = (rows[i + 1].innerText || "").toLowerCase();
          const nextIsAnotherItem =
            nextText.includes("labor -") ||
            nextText.includes("diy stand") ||
            nextText.includes("used bike") ||
            nextText.includes("used part") ||
            nextText.includes("tube ") ||
            TILE_5_NEW_PART_DESCRIPTIONS.some((desc) => nextText.includes(desc)) ||
            ZERO_DOLLAR_LOG_DESCRIPTIONS.some((desc) => nextText.includes(desc));
          if (!nextIsAnotherItem || nextText.includes("tax class") || nextText.includes("employee") || nextText.includes("nutrition")) {
            candidateContainers.push(rows[i + 1]);
          }
        }

        const hideAllPricingAndTax = isSafetyGear || isBenchFleet;
        const hideTaxOnly = isTile1To5HideTax && !hideAllPricingAndTax;

        candidateContainers.forEach((container) => {
          if (hideAllPricingAndTax || hideTaxOnly) {
            // 1. Hide labels for Tax & Tax Class (plus Price & Discount on Tile 6/7; always keep Employee visible everywhere)
            const labels = container.querySelectorAll("label, th, td, div, span");
            labels.forEach((el) => {
              if (el.children.length > 3) return;
              // Never hide the main cart table column header "TAX"
              if (el.tagName === "TH" && el.closest("thead")) return;
              const raw = (el.textContent || "").trim().toLowerCase().replace(/:$/, "");
              const isTaxLabel = raw === "tax" || raw === "tax class" || raw === "taxable";
              const isPriceOrDiscountLabel = raw === "price" || raw === "discount";
              const shouldHideLabel =
                isTaxLabel || (hideAllPricingAndTax && isPriceOrDiscountLabel);

              if (shouldHideLabel) {
                const fieldGroup =
                  el.closest(".field, .form-group, .control-group, li") ||
                  (el.tagName === "LABEL" && el.parentElement && el.parentElement.children.length <= 3
                    ? el.parentElement
                    : null);
                if (
                  fieldGroup &&
                  !fieldGroup.innerText.toLowerCase().includes("employee") &&
                  (!hideTaxOnly || !fieldGroup.innerText.toLowerCase().includes("price"))
                ) {
                  fieldGroup.classList.add("bici-hidden-zero-dollar-field");
                } else {
                  el.classList.add("bici-hidden-zero-dollar-field");
                  if (el.nextElementSibling) {
                    const nextTag = el.nextElementSibling.tagName;
                    if (nextTag === "INPUT" || nextTag === "SELECT" || nextTag === "SPAN" || nextTag === "DIV") {
                      el.nextElementSibling.classList.add("bici-hidden-zero-dollar-field");
                    }
                  }
                }
              }
            });

            // 2. Match inputs/selects directly by name/id/options (never hide Employee dropdown)
            const controls = container.querySelectorAll("input, select");
            controls.forEach((ctrl) => {
              const ident = (
                (ctrl.name || "") +
                " " +
                (ctrl.id || "") +
                " " +
                (ctrl.className || "") +
                " " +
                (ctrl.getAttribute("data-test") || "")
              ).toLowerCase();

              const optionText =
                ctrl.tagName === "SELECT"
                  ? Array.from(ctrl.options || [])
                      .map((o) => (o.textContent || "").trim().toLowerCase())
                      .join(" | ")
                  : "";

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
                  (ctrl.parentElement.innerText || "").toLowerCase().includes("tax"));

              const isPriceOrDiscountControl =
                (ident.includes("price") || ident.includes("discount")) &&
                !ident.includes("qty") &&
                !ident.includes("quantity") &&
                !ident.includes("employee");

              if (isTaxControl || (hideAllPricingAndTax && isPriceOrDiscountControl)) {
                ctrl.classList.add("bici-hidden-zero-dollar-field");
                const parentWrapper = ctrl.closest("label, .field, .form-group, .select-wrapper");
                if (
                  parentWrapper &&
                  !parentWrapper.innerText.toLowerCase().includes("employee") &&
                  (!hideTaxOnly || !parentWrapper.innerText.toLowerCase().includes("price"))
                ) {
                  parentWrapper.classList.add("bici-hidden-zero-dollar-field");
                }
              }
            });
          }

          // 3. On ALL Timed Items (Tile 1 Labor, Tile 2 DIY Stand Time, and Tile 7 Bench & Fleet Work Log):
          //    Add live calculated duration badge next to the Qty input box (both in the collapsed cart row and expanded row editor)
          if (timedSpec) {
            const qtyInputs = Array.from(container.querySelectorAll("input")).filter((inp) => {
              const idStr = ((inp.name || "") + " " + (inp.id || "") + " " + (inp.className || "")).toLowerCase();
              const val = (inp.value || "").trim();
              return (
                (idStr.includes("qty") || idStr.includes("quantity") || inp.type === "number" || /^\d+$/.test(val)) &&
                !idStr.includes("price") &&
                !idStr.includes("discount") &&
                !inp.classList.contains("bici-hidden-zero-dollar-field") &&
                inp.id !== "bici-qt-zip"
              );
            });

            qtyInputs.forEach((qtyInput) => {
              let badge = qtyInput.parentElement.querySelector(".bici-time-calc-badge");
              if (!badge) {
                badge = document.createElement("span");
                badge.className = "bici-time-calc-badge";
                qtyInput.insertAdjacentElement("afterend", badge);
              }
              const newLabel = formatTimedItemDuration(qtyInput.value, timedSpec.mins, timedSpec.unitLabel);
              if (badge.textContent !== newLabel) {
                badge.textContent = newLabel;
              }
              if (!qtyInput.dataset.biciTimeWired) {
                qtyInput.dataset.biciTimeWired = "1";
                const updateBadge = () => {
                  badge.textContent = formatTimedItemDuration(qtyInput.value, timedSpec.mins, timedSpec.unitLabel);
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

  // Always hide native "Misc." (#miscButton), "Labor" (#laborButton), and "Stand Time" in Quick-Tile view;
  // always show them in Standard (collapsed) view.
  function syncLegacyButtonsVisibility() {
    const shouldHide = !isCollapsed;
    const miscBtn = document.getElementById("miscButton");
    const laborBtn = document.getElementById("laborButton");
    const standTimeBtns = Array.from(
      document.querySelectorAll('button[data-automation="customAddItemButton"], button')
    ).filter((el) => (el.textContent || "").trim().toLowerCase() === "stand time");

    [miscBtn, laborBtn, ...standTimeBtns].forEach((btn) => {
      if (!btn) return;
      btn.classList.add("bici-legacy-hidden-btn");
      btn.style.display = shouldHide ? "none" : "";
    });
    document.body.classList.toggle("bici-hide-legacy-buttons", shouldHide);
  }

  // Locate Lightspeed Register's item search box and search button
  function findRegisterSearchControls() {
    const input =
      document.querySelector('input[placeholder="Item"]') ||
      document.querySelector("#item_search") ||
      document.querySelector('input[type="search"]');
    let searchBtn = null;
    if (input && input.parentElement) {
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

  // Map System ID -> internal Lightspeed Item ID for the 22 Non-Inventory Quick-Tile SKUs
  const SYSTEM_ID_TO_ITEM_ID = {
    "210000008162": "7855",
    "210000008163": "7856",
    "210000008164": "7857",
    "210000008165": "7858",
    "210000008166": "7859",
    "210000008167": "7860",
    "210000008168": "7861",
    "210000008169": "7862",
    "210000008170": "7863",
    "210000008171": "7864",
    "210000008172": "7865",
    "210000008173": "7866",
    "210000008174": "7867",
    "210000008175": "7868",
    "210000008176": "7869",
    "210000008177": "7870",
    "210000008178": "7871",
    "210000008179": "7872",
    "210000008180": "7873",
    "210000008181": "7874",
    "210000008182": "7875",
    "210000008183": "7876",
    "210000008196": "7889",
    "210000008197": "7890",
    "210000008199": "7892",
    "210000008200": "7893"
  };

  function findCartRowSaveButton(scope) {
    if (!scope) return null;
    return Array.from(
      scope.querySelectorAll("button, input[type='submit'], input[type='button'], a.button")
    ).find((b) => {
      const t = (b.textContent || b.value || "").trim().toLowerCase();
      return t === "save" || t === "done" || t === "ok";
    });
  }

  function dispatchEnterToSaveInput(inputEl) {
    if (!inputEl) return;
    ["keydown", "keypress", "keyup"].forEach((evName) => {
      inputEl.dispatchEvent(
        new KeyboardEvent(evName, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
    });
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

  function isZeroOrEmptyPriceInput(ctrl) {
    if (!ctrl || ctrl.tagName !== "INPUT") return false;
    const raw = (ctrl.value || "").replace(/[$,\s]/g, "");
    if (raw === "") return true;
    const n = parseFloat(raw);
    return Number.isFinite(n) && Math.abs(n) < 0.001;
  }

  function findCartRowCancelButton(scope) {
    if (!scope) return null;
    return (
      scope.querySelector('button[onclick*="cancelInlineEditLine"], a[onclick*="cancelInlineEditLine"]') ||
      Array.from(
        scope.querySelectorAll("button, input[type='button'], a.button")
      ).find((b) => (b.textContent || b.value || "").trim().toLowerCase() === "cancel")
    );
  }

  function createHiddenInput(type, name, className, val, extra) {
    const el = document.createElement("input");
    el.type = type;
    el.name = name;
    el.className = className;
    if (extra && extra.id) el.id = extra.id;
    if (type === "checkbox") {
      el.checked = Boolean(extra && extra.checked);
      el.defaultChecked = el.checked;
    } else {
      el.value = val;
    }
    return el;
  }

  function updateCollapsedRowCellsOptimistically(row, targetPrice) {
    if (!row) return;
    row.style.display = "";
    const directCells = row.querySelectorAll("td.popdisplay_price, td.popdisplay_subtotal");
    if (directCells.length > 0) {
      directCells.forEach((td) => {
        if (/^\$?0\.00$/.test((td.textContent || "").trim())) {
          td.textContent = "$" + targetPrice;
        }
      });
      return;
    }
    const table = row.closest("table");
    const headerMap = [];
    if (table) {
      const headRow = table.querySelector("thead tr");
      if (headRow) {
        Array.from(headRow.children).forEach((th) => {
          const span = th.colSpan || 1;
          const hTxt = (th.textContent || "").toLowerCase();
          for (let s = 0; s < span; s++) headerMap.push(hTxt);
        });
      }
    }
    const cells = row.querySelectorAll("td");
    let colIdx = 0;
    cells.forEach((td) => {
      const thText = headerMap[colIdx] || "";
      colIdx += td.colSpan || 1;
      const tdIdent = (
        (td.className || "") +
        " " +
        (td.id || "") +
        " " +
        (td.getAttribute("data-automation") || "")
      ).toLowerCase();
      const txt = (td.textContent || "").trim();
      const isDiscountOrTax =
        thText.includes("disc") ||
        thText.includes("tax") ||
        tdIdent.includes("disc") ||
        tdIdent.includes("tax");
      const isDescCell =
        thText.includes("desc") ||
        Boolean(td.querySelector('a[data-automation="saleLineItemDescriptionLink"]'));
      if (
        !isDiscountOrTax &&
        !isDescCell &&
        !td.querySelector("input, select, button") &&
        /^\$?0\.00$/.test(txt)
      ) {
        const targetNode =
          td.children.length === 1 && (td.firstElementChild.textContent || "").trim() === txt
            ? td.firstElementChild
            : td;
        targetNode.textContent = "$" + targetPrice;
      }
    });
  }

  function applyPendingCustomPriceToCart() {
    if (!pendingCustomPrice) return false;
    if (Date.now() > pendingCustomPrice.expiresAt) {
      setPendingCustomPrice(null);
      return false;
    }

    const matchKey = (pendingCustomPrice.lsMatch || "").toLowerCase();
    const matchCode = (pendingCustomPrice.code || "").toLowerCase();

    const tryPopulatePriceInput = (priceInput, containerScope) => {
      if (!priceInput) return false;
      const targetPrice = pendingCustomPrice.priceStr;
      setPendingCustomPrice(null);
      setNativeInputValue(priceInput, targetPrice);
      const saveBtn =
        (containerScope && containerScope.querySelector('button[onclick*="submitInlineEditLine"]')) ||
        findCartRowSaveButton(containerScope || priceInput.closest("tr, form, div"));
      if (saveBtn) {
        saveBtn.click();
      } else {
        dispatchEnterToSaveInput(priceInput);
      }
      if (document.querySelector("tr.edit_row")) {
        setSuppressAutoExpand(true, 3000);
      }
      setTimeout(sanitizeZeroDollarLineEditors, 200);
      return true;
    };

    // 0. Fast path for live Lightspeed register.php: tr.edit_row with input[name="edit_item_price"]
    //    Runs while tr.edit_row is hidden via body.bici-suppress-auto-expand so no visual flash occurs.
    const editRows = Array.from(document.querySelectorAll("tr.edit_row"));
    for (let i = editRows.length - 1; i >= 0; i--) {
      const editRow = editRows[i];
      const priceInput = editRow.querySelector(
        'input[name="edit_item_price"], input[id^="edit_item_price_"], input[name*="price"]'
      );
      if (priceInput && isZeroOrEmptyPriceInput(priceInput)) {
        return tryPopulatePriceInput(priceInput, editRow);
      }
    }

    // 0B. Direct collapsed-row price save when addMultipleUserItems inserts <tr id="line_<lineID>_3" class="popdisplay_line">
    //     at $0.00 without calling inlineEditLine or opening tr.edit_row.
    const inlineEditInFlight =
      document.documentElement &&
      typeof document.documentElement.hasAttribute === "function" &&
      document.documentElement.hasAttribute("data-bici-inline-edit-in-flight");
    if (!inlineEditInFlight && editRows.length === 0) {
      const knownSet = new Set(
        Array.isArray(pendingCustomPrice.knownRowIds) ? pendingCustomPrice.knownRowIds : []
      );
      const pendingItemId = pendingCustomPrice.itemId || "";
      const collapsedRows = Array.from(
        document.querySelectorAll('tr.popdisplay_line, tr[id^="line_"][id$="_3"]')
      );
      for (let i = collapsedRows.length - 1; i >= 0; i--) {
        const row = collapsedRows[i];
        if (row.dataset && row.dataset.biciDirectPriceSaved === "1") continue;
        const idMatch = /^line_(\d+)_3$/.exec(row.id || "");
        if (!idMatch) continue;
        const lineId = idMatch[1];
        const rowText = (row.innerText || row.textContent || "").toLowerCase();
        const itemCell = row.querySelector('[class*="sale-line-item-description-"]');
        const domItemMatch = itemCell
          ? /sale-line-item-description-(\d+)/.exec(itemCell.className || "")
          : null;
        const resolvedItemId = pendingItemId || (domItemMatch ? domItemMatch[1] : "");
        const hasItemClass = Boolean(
          pendingItemId && row.querySelector(`.sale-line-item-description-${pendingItemId}`)
        );
        const matchesDesc = Boolean((matchKey && rowText.includes(matchKey)) || hasItemClass);
        const priceCell = row.querySelector("td.popdisplay_price");
        const hasZeroPrice = priceCell
          ? /^\$?0\.00$/.test((priceCell.textContent || "").trim())
          : rowText.includes("$0.00");
        const isNewRow = !knownSet.has(row.id);
        if (!isNewRow && !(matchesDesc && hasZeroPrice)) continue;
        if (isNewRow && !hasZeroPrice && !matchesDesc) continue;

        const targetPrice = pendingCustomPrice.priceStr;
        const isTaxable = Boolean(pendingCustomPrice.isTaxable);
        const taxClassId = pendingCustomPrice.taxClassId || "1";
        const qtyInput = row.querySelector(
          'input[id^="transaction_line_qout_"], input[data-automation="saleLineItemQuantity"]'
        );
        const qtyVal = qtyInput && qtyInput.value ? String(qtyInput.value).trim() : "1";

        updateCollapsedRowCellsOptimistically(row, targetPrice);
        row.dataset.biciDirectPriceSaved = "1";
        setPendingCustomPrice(null);

        const existingBox = document.getElementById(`bici-direct-save-${lineId}`);
        if (existingBox) existingBox.remove();

        const directBox = document.createElement("div");
        directBox.id = `bici-direct-save-${lineId}`;
        directBox.style.cssText = "display:none !important;";

        const lineClass = `transaction_line_${lineId}`;
        directBox.appendChild(createHiddenInput("text", "edit_item_note", lineClass, ""));
        directBox.appendChild(createHiddenInput("text", "edit_item_quantity", lineClass, qtyVal));
        directBox.appendChild(
          createHiddenInput("text", "edit_item_price", `${lineClass} money`, targetPrice, {
            id: `edit_item_price_${lineId}`
          })
        );
        directBox.appendChild(createHiddenInput("text", "edit_item_class", lineClass, taxClassId));
        directBox.appendChild(createHiddenInput("text", "edit_item_discount", lineClass, "0"));
        directBox.appendChild(
          createHiddenInput("checkbox", "edit_item_tax", lineClass, "on", { checked: isTaxable })
        );

        const empId = resolveSessionEmployeeId();
        if (empId) {
          directBox.appendChild(createHiddenInput("text", "employee_id", lineClass, empId));
        }

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.id = `bici-direct-save-btn-${lineId}`;
        saveBtn.textContent = "Save";
        directBox.appendChild(saveBtn);

        if (document.body) {
          document.body.appendChild(directBox);
          const safeItemId = /^\d+$/.test(String(resolvedItemId || "")) ? String(resolvedItemId) : "";
          runMainWorldBridge(
            `if (window.merchantos && window.merchantos.register && typeof window.merchantos.register.submitInlineEditLine === 'function') { window.merchantos.register.submitInlineEditLine(document.getElementById('bici-direct-save-btn-${lineId}') || document.getElementById('bici-direct-save-${lineId}'),'transaction_line',${lineId},${lineId},'${safeItemId}'); } return false;`
          );
          setTimeout(() => {
            if (directBox.parentNode) directBox.remove();
          }, 1500);
        }

        setSuppressAutoExpand(false);
        setTimeout(sanitizeZeroDollarLineEditors, 250);
        return true;
      }
    }

    // 1. Fast path: Auto-focused line price input in non-tr.edit_row mock harnesses
    const active = document.activeElement;
    if (
      active &&
      active.tagName === "INPUT" &&
      !active.closest("#bici-quick-tile-root") &&
      active.closest("table")
    ) {
      const activeIdent = ((active.name || "") + " " + (active.id || "") + " " + (active.className || "")).toLowerCase();
      const parentRow = active.closest("tr");
      const nearbyText = (parentRow ? parentRow.innerText || "" : "").toLowerCase();
      const rowMatches =
        (!matchKey || nearbyText.includes(matchKey) || (matchCode && nearbyText.includes(matchCode))) ||
        activeIdent.includes("price");
      if (
        rowMatches &&
        !activeIdent.includes("qty") &&
        !activeIdent.includes("quantity") &&
        !activeIdent.includes("discount") &&
        !activeIdent.includes("search") &&
        isZeroOrEmptyPriceInput(active)
      ) {
        return tryPopulatePriceInput(active, parentRow);
      }
    }

    // 2. Table scan fallback path for local test harnesses: scan cart rows from bottom to top
    const tables = Array.from(document.querySelectorAll("table")).filter(
      (t) => !t.closest("#bici-quick-tile-root")
    );
    for (const table of tables) {
      const rows = Array.from(table.querySelectorAll("tr"));
      for (let i = rows.length - 1; i >= 0; i--) {
        const row = rows[i];
        const rowText = (row.innerText || "").toLowerCase();
        const matchesItem =
          (matchKey && rowText.includes(matchKey)) ||
          (matchCode && rowText.includes(matchCode));
        if (!matchesItem) continue;

        const scopes = [row];
        if (rows[i + 1]) scopes.push(rows[i + 1]);
        for (const sc of scopes) {
          const inputs = Array.from(sc.querySelectorAll("input:not(.bici-hidden-zero-dollar-field)"));
          const priceInput = inputs.find((inp) => {
            const ident = (
              (inp.name || "") +
              " " +
              (inp.id || "") +
              " " +
              (inp.className || "") +
              " " +
              (inp.getAttribute("placeholder") || "")
            ).toLowerCase();
            return (
              ident.includes("price") &&
              !ident.includes("qty") &&
              !ident.includes("quantity") &&
              !ident.includes("discount") &&
              !ident.includes("cost") &&
              isZeroOrEmptyPriceInput(inp)
            );
          });
          if (priceInput) {
            return tryPopulatePriceInput(priceInput, sc);
          }
        }
      }
    }
    return false;
  }

  function collapsePendingZeroEditRow() {
    if (!pendingAutoCollapseZeroRow) return false;
    if (Date.now() > pendingAutoCollapseZeroRow.expiresAt) {
      pendingAutoCollapseZeroRow = null;
      return false;
    }

    const editRows = Array.from(document.querySelectorAll("tr.edit_row"));
    if (editRows.length === 0) return false;

    const editRow = editRows[editRows.length - 1];
    // Closing via cancelInlineEditLine leaves the already-added $0.00 line item in the cart without an extra save round-trip
    const closeBtn = findCartRowCancelButton(editRow) || findCartRowSaveButton(editRow);
    if (closeBtn) {
      pendingAutoCollapseZeroRow = null;
      closeBtn.click();
      setSuppressAutoExpand(true, 2500);
      setTimeout(sanitizeZeroDollarLineEditors, 150);
      return true;
    }
    return false;
  }

  function processPendingEditRows() {
    if (processingPendingEditRow) return;
    processingPendingEditRow = true;
    try {
      applyPendingCustomPriceToCart();
      if (pendingAutoCollapseZeroRow && document.documentElement && typeof document.documentElement.getAttribute === "function") {
        const blockedTs = parseInt(document.documentElement.getAttribute("data-bici-zero-blocked-ts") || "0", 10) || 0;
        if (blockedTs >= pendingAutoCollapseZeroRow.startedAt && !document.querySelector("tr.edit_row")) {
          pendingAutoCollapseZeroRow = null;
        }
      }
      collapsePendingZeroEditRow();
      syncSuppressAutoExpandCleanup();
    } finally {
      processingPendingEditRow = false;
    }
  }

  // Add item to live Lightspeed cart via single-call window.merchantos.register.addMultipleUserItems bridge when available,
  // falling back to #add_search_item_text + #registerItemSearch for Tile 5 retail SKUs or local HTML test harnesses.
  function addSkuToLightspeedRegister(code, label, customSku, count, priceDisplay) {
    const qtyCount = parseInt(count || 1, 10) || 1;
    const { input, searchBtn } = findRegisterSearchControls();
    const toast = document.getElementById("bici-qt-toast");

    ensureMainWorldInlineEditHook();

    const internalItemId = SYSTEM_ID_TO_ITEM_ID[code];
    const registerSearchBtn = document.getElementById("registerItemSearch");
    const hasMerchantosRegister = Boolean(
      registerSearchBtn && (registerSearchBtn.getAttribute("onclick") || "").includes("merchantos.register")
    );

    if (
      internalItemId &&
      /^\d+$/.test(String(internalItemId)) &&
      /^\d+$/.test(String(qtyCount)) &&
      hasMerchantosRegister
    ) {
      runMainWorldBridge(
        `window.merchantos.register.addMultipleUserItems('${internalItemId}','${qtyCount}'); return false;`
      );
    } else {
      if (!input) {
        if (toast) {
          toast.style.display = "block";
          toast.textContent = "Could not locate Lightspeed Item input box on this screen.";
        }
        return;
      }

      let step = 0;
      function triggerSingleAdd() {
        input.focus();
        input.value = code;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        if (searchBtn) {
          searchBtn.click();
        } else {
          input.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
          );
        }
        step++;
        if (step < qtyCount) {
          setTimeout(triggerSingleAdd, 650);
        }
      }
      triggerSingleAdd();
    }

    if (pendingCustomPrice || pendingAutoCollapseZeroRow) {
      setTimeout(processPendingEditRows, 50);
      setTimeout(processPendingEditRows, 200);
    }
    setTimeout(sanitizeZeroDollarLineEditors, 200);

    if (toast) {
      toast.style.display = "block";
      const unitMins = activeMenu === "diy" ? 30 : 10;
      const qtyMsg = qtyCount > 1 ? ` (Qty ${qtyCount} = ${qtyCount * unitMins} mins)` : "";
      const priceMsg = priceDisplay ? ` @ $${priceDisplay}` : "";
      toast.textContent = `Added "${label}"${priceMsg}${qtyMsg} (System ID ${code} · ${customSku}) to Register.`;
      setTimeout(() => {
        toast.style.display = "none";
      }, 3500);
    }
  }

  // Locate Lightspeed Register's Customer search box and Search button
  function findCustomerSearchControls() {
    const input =
      document.querySelector('input[placeholder="Search Customers"]') ||
      document.querySelector("#customer_search") ||
      document.querySelector("#add_search_customer_text") ||
      Array.from(document.querySelectorAll("input[type='text'], input[type='search']")).find((el) =>
        (el.getAttribute("placeholder") || "").toLowerCase().includes("customer")
      );
    let searchBtn = null;
    if (input && input.closest("form, div")) {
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

  // Attach Walk-In ZIP Customer Profile to the current sale (if No Customer Selected)
  function attachZipCustomerToSale(rawZip) {
    const zip = (rawZip || "").trim().replace(/[^0-9]/g, "");
    const toast = document.getElementById("bici-qt-toast");
    if (zip.length !== 5) {
      if (toast) {
        toast.style.display = "block";
        toast.textContent = "Please enter a 5-digit ZIP code (e.g., 93101, 93109, or 93454).";
      }
      return;
    }

    const { input, searchBtn } = findCustomerSearchControls();
    if (!input) {
      if (toast) {
        toast.style.display = "block";
        toast.textContent =
          "A customer is already attached to this sale (click 'Remove' next to the customer name first if you want to change it).";
      }
      return;
    }

    const query = `ZIP ${zip}`;
    input.focus();
    input.value = query;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));

    if (searchBtn) {
      searchBtn.click();
    } else {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
      );
    }

    if (toast) {
      toast.style.display = "block";
      toast.textContent = `Attached anonymous demographic profile "Walk-In, ZIP ${zip}" to this sale.`;
      setTimeout(() => {
        toast.style.display = "none";
      }, 4000);
    }
  }

  // Sync visibility of the Anonymous Customer ZIP dropdown based on whether a customer is already selected
  function syncZipControlVisibility() {
    const zipGroup = document.querySelector(".bici-qt-zip-group");
    if (!zipGroup) return;
    const { input } = findCustomerSearchControls();
    const isCustomerSearchVisible = Boolean(input && input.offsetParent !== null);
    if (isCollapsed || !isCustomerSearchVisible) {
      zipGroup.style.display = "none";
    } else {
      zipGroup.style.display = "flex";
      const zipSelect = zipGroup.querySelector("#bici-qt-zip");
      if (zipSelect && zipSelect.value !== "") {
        zipSelect.value = "";
      }
    }
  }

  // Non-blocking GPU FLIP transition when opening a tile or returning to tile home
  function applyPendingFlipTransition(container) {
    const openInfo = pendingFlipOpen;
    const closeInfo = pendingFlipClose;
    pendingFlipOpen = null;
    pendingFlipClose = null;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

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
              duration: 140,
              easing: "cubic-bezier(0.2, 0, 0, 1)"
            }
          );
        }
      }
    } else if (closeInfo && closeInfo.rect && closeInfo.rect.width > 0) {
      const allTiles = Array.from(container.querySelectorAll(".bici-qt-tile"));
      const targetTile = closeInfo.menu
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
              duration: 135,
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
                { duration: 120, easing: "ease-out" }
              );
            }
          });
        }
      }
    }
  }

  function renderPanel(container) {
    const zipValue = container.dataset.zip || "";
    container.classList.toggle("bici-collapsed", isCollapsed);

    let bodyHtml = "";
    if (isCollapsed) {
      bodyHtml = "";
    } else if (!activeMenu) {
      bodyHtml = `
        <div class="bici-qt-grid-home">
          <button type="button" class="bici-qt-tile bici-theme-blue" data-menu="labor">
            <div class="bici-qt-tile-title">Service &amp; Repair Labor</div>
            <div class="bici-qt-tile-desc">10-Min Blocks: Acoustic ($10 = $60/hr) &amp; E-Bike/Cargo ($15 = $90/hr) + Flat Fix</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-green" data-menu="diy">
            <div class="bici-qt-tile-title">DIY Stand Time &amp; Donations</div>
            <div class="bici-qt-tile-desc">30-Min Stand Time Blocks ($5 = $10/hr) &amp; Cash Donations</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-amber" data-menu="bikes">
            <div class="bici-qt-tile-title">Used &amp; Refurbished Bikes</div>
            <div class="bici-qt-tile-desc">Adult Refurbished, Youth Refurbished &amp; As-Is Project Bikes</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-purple" data-menu="usedParts">
            <div class="bici-qt-tile-title">Used Parts</div>
            <div class="bici-qt-tile-desc">Wheels/Tires, Drivetrain/Brakes, Cockpit/Seating, Frames/Forks &amp; Small Bin</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-indigo" data-menu="newParts">
            <div class="bici-qt-tile-title">Quick New Parts</div>
            <div class="bici-qt-tile-desc">Top Unboxed Counter Staples: Tubes, Patch Kits, U-Locks, Retail Lights &amp; Cables</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-teal" data-menu="safety">
            <div class="bici-qt-tile-title">Community Safety Gear</div>
            <div class="bici-qt-tile-desc">Free Safety Helmet &amp; Light Set Distribution</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-slate" data-menu="bench">
            <div class="bici-qt-tile-title">Bench &amp; Fleet Work Log</div>
            <div class="bici-qt-tile-desc">10-Min Blocks: Floor Bike Refurbishment, Edu Fleets (South/North/SYV), CWA Trishaws &amp; Bike Valet</div>
          </button>
        </div>
      `;
    } else {
      const menu = SUBMENUS[activeMenu];
      if (activePromptItem) {
        const presetsHtml = (activePromptItem.presets || [])
          .map(
            (amt) =>
              `<button type="button" class="bici-price-preset-btn" data-preset-price="${amt}">$${amt}</button>`
          )
          .join("");
        bodyHtml = `
          <div class="bici-qt-subpane ${menu.theme || ""}">
            <div class="bici-qt-submenu-header">
              <div class="bici-qt-submenu-title">${activePromptItem.name} — Enter or Select Price</div>
              <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" title="Back to ${menu.title}" aria-label="Back to ${menu.title}">
                <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                  <path d="M10 4L2 11l8 7v-4.2c5.6 0 9.5 1.9 12 6.2-1-6.4-4.5-11.2-12-11.8V4z" fill="currentColor" />
                </svg>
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
              <div class="bici-price-error" id="bici-qt-price-error" style="display:none;">Enter a valid dollar amount greater than $0.00.</div>
            </div>
          </div>
        `;
      } else {
        const formatSelectedDuration = (blocks, unitMins) => {
          const totalMins = blocks * unitMins;
          if (totalMins < 60) return `${totalMins} Min`;
          const hrs = totalMins / 60;
          return hrs === 1 ? "1 Hour" : `${hrs} Hours`;
        };

        const renderItemButton = (item) => {
          let displayName = item.name;
          let displayPrice = item.price;

          if (item.timed) {
            const isDiy = activeMenu === "diy";
            const m = activeMenu === "labor" ? laborBlockMultiplier : isDiy ? diyBlockMultiplier : benchBlockMultiplier;
            const durLabel = formatSelectedDuration(m, isDiy ? 30 : 10);

            if (activeMenu === "bench") {
              displayName = `${item.baseName} (${durLabel})`;
              displayPrice = `$0.00 · ${durLabel}`;
            } else {
              displayName = `${item.baseName} — ${durLabel} ${item.rateSuffix}`;
              displayPrice = `$${(item.unitPrice * m).toFixed(2)}`;
            }
          }

          return `
        <button type="button" class="bici-qt-item-btn" data-sku="${item.code}" data-custom="${item.sku}" data-label="${displayName}" data-timed="${item.timed ? "1" : "0"}" data-prompt="${item.promptPrice ? "1" : "0"}">
          <div class="bici-qt-item-name">${displayName}</div>
          <div class="bici-qt-item-meta">
            <span class="bici-qt-price">${displayPrice}</span>
          </div>
        </button>
      `;
        };

        const timedItems = menu.items.filter((item) => Boolean(item.timed));
        const untimedItems = menu.items.filter((item) => !item.timed);

        const durationBarConfigs = {
          labor: [
            [1, "10 Min"],
            [2, "20 Min"],
            [3, "30 Min"],
            [4, "40 Min"],
            [5, "50 Min"],
            [6, "1 Hour"],
            [9, "1.5 Hours"]
          ],
          diy: [
            [1, "30 Min"],
            [2, "1 Hour"],
            [3, "1.5 Hours"],
            [4, "2 Hours"],
            [6, "3 Hours"]
          ],
          bench: [
            [1, "10 Min"],
            [2, "20 Min"],
            [3, "30 Min"],
            [4, "40 Min"],
            [6, "1 Hour"],
            [9, "1.5 Hours"],
            [12, "2 Hours"]
          ]
        };
        const durationMultMap = {
          labor: laborBlockMultiplier,
          diy: diyBlockMultiplier,
          bench: benchBlockMultiplier
        };
        const barOptions = durationBarConfigs[activeMenu];
        const currentMult = durationMultMap[activeMenu];
        const durationBarHtml = barOptions
          ? `<div class="bici-bench-duration-bar" role="radiogroup" aria-label="Duration">${barOptions
              .map(([mult, label]) => {
                const isSelected = currentMult === mult;
                return `<button type="button" class="bici-bench-dur-btn ${isSelected ? "active" : ""}" data-target="${activeMenu}" data-mult="${mult}" aria-pressed="${isSelected}">${label}</button>`;
              })
              .join("")}</div>`
          : "";

        const timedGroupBoxHtml =
          timedItems.length > 0
            ? `
          <div class="bici-duration-group-box">
            ${durationBarHtml}
            <div class="bici-qt-grid-items">
              ${timedItems.map(renderItemButton).join("")}
            </div>
          </div>
        `
            : "";

        const untimedSectionHtml =
          untimedItems.length > 0
            ? `
          <div class="bici-qt-grid-items">
            ${untimedItems.map(renderItemButton).join("")}
          </div>
        `
            : "";

        bodyHtml = `
        <div class="bici-qt-subpane ${menu.theme || ""}">
          <div class="bici-qt-submenu-header">
            <div class="bici-qt-submenu-title">${menu.title}</div>
            <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn" title="Back to Tile Home" aria-label="Back to Tile Home">
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path d="M10 4L2 11l8 7v-4.2c5.6 0 9.5 1.9 12 6.2-1-6.4-4.5-11.2-12-11.8V4z" fill="currentColor" />
              </svg>
            </button>
          </div>
          ${timedGroupBoxHtml}
          ${untimedSectionHtml}
        </div>
      `;
      }
    }

    const southGroupHtml = `
      <optgroup label="South County (SB / Goleta / Carp)">
        <option value="93101">93101 — SB Downtown / East / West</option>
        <option value="93103">93103 — SB Eastside / Riviera</option>
        <option value="93105">93105 — SB Midtown / San Roque</option>
        <option value="93108">93108 — Montecito</option>
        <option value="93109">93109 — SB Mesa / SBCC</option>
        <option value="93110">93110 — SB Outer State / Hope</option>
        <option value="93111">93111 — Goleta East</option>
        <option value="93117">93117 — Goleta / Isla Vista / UCSB</option>
        <option value="93013">93013 — Carpinteria</option>
      </optgroup>
    `;

    const northGroupHtml = `
      <optgroup label="North County &amp; Santa Ynez Valley">
        <option value="93454">93454 — Santa Maria (South / East)</option>
        <option value="93455">93455 — Orcutt / SM South</option>
        <option value="93458">93458 — Santa Maria (North / West)</option>
        <option value="93434">93434 — Guadalupe</option>
        <option value="93436">93436 — Lompoc</option>
        <option value="93427">93427 — Buellton</option>
        <option value="93463">93463 — Solvang</option>
        <option value="93460">93460 — Santa Ynez</option>
      </optgroup>
    `;

    const isSantaMariaShop =
      (document.title || "").toLowerCase().includes("santa maria") ||
      (document.body && (document.body.innerText || "").slice(0, 300).toLowerCase().includes("santa maria"));

    const orderedZipGroupsHtml = isSantaMariaShop
      ? `${northGroupHtml}${southGroupHtml}`
      : `${southGroupHtml}${northGroupHtml}`;

    const collapseTooltip = isCollapsed
      ? "Expand MOVE Warp-Speed Panel"
      : "Collapse MOVE Warp-Speed Panel (Show Standard Lightspeed View)";
    const collapseSvg = isCollapsed
      ? '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M7 9.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>'
      : '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M7 14.5l5-5 5 5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>';
    const collapsedHeaderAttr = isCollapsed
      ? ' title="Click anywhere on this bar to expand the MOVE Warp-Speed Panel"'
      : "";

    container.innerHTML = `
      <div class="bici-qt-header"${collapsedHeaderAttr}>
        <div class="bici-qt-brand">
          <span class="bici-qt-badge">MOVE Warp-Speed v1.1</span>
          <div>
            <div class="bici-qt-title">Bici Centro Register</div>
            ${isCollapsed ? '<div class="bici-qt-subtitle">Collapsed — Standard Lightspeed View Active (Click bar to expand)</div>' : ""}
          </div>
        </div>
        <div class="bici-qt-controls">
          <div class="bici-qt-zip-group" title="Select Anonymous Customer ZIP to attach the matching Walk-In, ZIP 93xxx demographic profile" style="${isCollapsed ? "display:none;" : ""}">
            <label for="bici-qt-zip">Anonymous customer ZIP:</label>
            <select id="bici-qt-zip" class="bici-qt-zip-select">
              <option value="">— Select ZIP —</option>
              ${orderedZipGroupsHtml}
              <optgroup label="Outside SB County">
                <option value="00000">00000 — Out of Area / Visitor</option>
              </optgroup>
            </select>
          </div>
          <button type="button" class="bici-qt-btn-collapse ${isCollapsed ? "is-collapsed" : ""}" id="bici-qt-toggle-collapse" title="${collapseTooltip}" aria-label="${collapseTooltip}">
            ${collapseSvg}
          </button>
        </div>
      </div>
      <div class="bici-bench-mode-banner" id="bici-bench-mode-banner">
        <span id="bici-bench-mode-msg">🔧 <strong>BENCH &amp; FLEET LOG MODE ACTIVE</strong></span>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="bici-bench-zero-btn" id="bici-bench-zero-btn" style="display:none;">Apply 100% Shop / Fleet Use ($0.00)</button>
          <button type="button" class="bici-bench-zero-btn" id="bici-bench-finish-btn" style="display:none;">✓ Complete $0.00 Log Now →</button>
        </div>
      </div>
      ${bodyHtml}
      <div class="bici-qt-status-toast" id="bici-qt-toast"></div>
    `;

    // Wire events
    const zipSelect = container.querySelector("#bici-qt-zip");
    if (zipSelect) {
      zipSelect.addEventListener("change", (e) => {
        const selectedZip = e.target.value;
        container.dataset.zip = selectedZip;
        if (selectedZip) {
          attachZipCustomerToSale(selectedZip);
        }
      });
    }

    const toggleCollapseBtn = container.querySelector("#bici-qt-toggle-collapse");
    if (toggleCollapseBtn) {
      toggleCollapseBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        activePromptItem = null;
        isCollapsed = !isCollapsed;
        syncLegacyButtonsVisibility();
        renderPanel(container);
      });
    }

    const headerBar = container.querySelector(".bici-qt-header");
    if (headerBar && isCollapsed) {
      headerBar.addEventListener("click", (e) => {
        if (e.target.closest("#bici-qt-toggle-collapse")) return;
        activePromptItem = null;
        isCollapsed = false;
        syncLegacyButtonsVisibility();
        renderPanel(container);
      });
    }

    syncLegacyButtonsVisibility();
    syncZipControlVisibility();
    sanitizeZeroDollarLineEditors();
    filterLocationSpecificTaxDiscounts();
    checkAndApplyBenchFleetDiscount();

    const benchZeroBtn = container.querySelector("#bici-bench-zero-btn");
    if (benchZeroBtn) {
      benchZeroBtn.addEventListener("click", () => {
        lastAutoDiscountSig = "";
        triggerShopFleetDiscount19();
      });
    }

    const benchFinishBtn = container.querySelector("#bici-bench-finish-btn");
    if (benchFinishBtn) {
      benchFinishBtn.addEventListener("click", () => {
        triggerCompleteZeroDollarSale();
      });
    }

    const backBtn = container.querySelector("#bici-qt-back-btn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        if (activePromptItem) {
          activePromptItem = null;
          pendingFlipOpen = null;
          pendingFlipClose = null;
          renderPanel(container);
          return;
        }
        const subpane = container.querySelector(".bici-qt-subpane");
        pendingFlipClose = subpane
          ? { menu: activeMenu, rect: subpane.getBoundingClientRect() }
          : null;
        pendingFlipOpen = null;
        activeMenu = null;
        renderPanel(container);
      });
    }

    const submitPromptPrice = (rawVal) => {
      if (!activePromptItem) return;
      const cleaned = String(rawVal || "").replace(/[$,\s]/g, "");
      const parsed = parseFloat(cleaned);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 25000) {
        const errEl = container.querySelector("#bici-qt-price-error");
        if (errEl) errEl.style.display = "block";
        const inp = container.querySelector("#bici-qt-custom-price-input");
        if (inp) inp.focus();
        return;
      }
      const priceStr = parsed.toFixed(2);
      const chosen = activePromptItem;
      const knownRowIds = Array.from(
        document.querySelectorAll('tr.popdisplay_line, tr[id^="line_"][id$="_3"]')
      ).map((r) => r.id);
      if (!cachedEmployeeId) preloadSessionEmployeeId();
      pendingAutoCollapseZeroRow = null;
      setPendingCustomPrice({
        code: chosen.code,
        itemId: SYSTEM_ID_TO_ITEM_ID[chosen.code] || "",
        lsMatch: chosen.lsMatch || "",
        label: chosen.name,
        isTaxable: chosen.tax === "Taxable",
        taxClassId: chosen.code === "210000008199" ? "4" : "1",
        priceStr,
        knownRowIds,
        expiresAt: Date.now() + 8000
      });
      setSuppressAutoExpand(true, 5000);
      activePromptItem = null;
      pendingFlipOpen = null;
      pendingFlipClose = null;
      renderPanel(container);
      addSkuToLightspeedRegister(chosen.code, chosen.name, chosen.sku, 1, priceStr);
    };

    container.querySelectorAll(".bici-price-preset-btn").forEach((presetBtn) => {
      presetBtn.addEventListener("click", () => {
        submitPromptPrice(presetBtn.getAttribute("data-preset-price"));
      });
    });

    const priceForm = container.querySelector("#bici-qt-price-form");
    const customPriceInput = container.querySelector("#bici-qt-custom-price-input");
    if (priceForm && customPriceInput) {
      priceForm.addEventListener("submit", (e) => {
        e.preventDefault();
        submitPromptPrice(customPriceInput.value);
      });
      customPriceInput.addEventListener("input", () => {
        const errEl = container.querySelector("#bici-qt-price-error");
        if (errEl) errEl.style.display = "none";
      });
      customPriceInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          submitPromptPrice(customPriceInput.value);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          activePromptItem = null;
          pendingFlipOpen = null;
          pendingFlipClose = null;
          renderPanel(container);
        }
      });
      requestAnimationFrame(() => customPriceInput.focus());
    }

    container.querySelectorAll(".bici-bench-dur-btn").forEach((durBtn) => {
      durBtn.addEventListener("click", () => {
        const mult = parseInt(durBtn.getAttribute("data-mult") || "1", 10) || 1;
        const target = durBtn.getAttribute("data-target");
        if (target === "labor") laborBlockMultiplier = mult;
        else if (target === "diy") diyBlockMultiplier = mult;
        else if (target === "bench") benchBlockMultiplier = mult;
        renderPanel(container);
      });
    });

    container.querySelectorAll(".bici-qt-tile").forEach((tile) => {
      tile.addEventListener("click", () => {
        const menuKey = tile.getAttribute("data-menu");
        pendingFlipOpen = { menu: menuKey, rect: tile.getBoundingClientRect() };
        pendingFlipClose = null;
        activePromptItem = null;
        activeMenu = menuKey;
        renderPanel(container);
      });
    });

    container.querySelectorAll(".bici-qt-item-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sku = btn.getAttribute("data-sku");
        const customSku = btn.getAttribute("data-custom");
        const label = btn.getAttribute("data-label");
        const isPrompt = btn.getAttribute("data-prompt") === "1";
        if (isPrompt && activeMenu && SUBMENUS[activeMenu]) {
          const itemObj = SUBMENUS[activeMenu].items.find((it) => it.code === sku);
          if (itemObj) {
            activePromptItem = itemObj;
            pendingFlipOpen = null;
            pendingFlipClose = null;
            renderPanel(container);
            return;
          }
        }
        const isTimed = btn.getAttribute("data-timed") === "1";
        let count = 1;
        if (isTimed) {
          if (activeMenu === "labor") count = laborBlockMultiplier;
          else if (activeMenu === "diy") count = diyBlockMultiplier;
          else if (activeMenu === "bench") count = benchBlockMultiplier;
        }
        if (activeMenu === "safety" || activeMenu === "bench") {
          setPendingCustomPrice(null);
          const now = Date.now();
          pendingAutoCollapseZeroRow = { startedAt: now, expiresAt: now + 5000 };
          setSuppressAutoExpand(true, 5000);
        }
        addSkuToLightspeedRegister(sku, label, customSku, count);
      });
    });

    applyPendingFlipTransition(container);
  }

  function initQuickTileOverlay() {
    const { input } = findRegisterSearchControls();
    if (!input) return;

    const navBar = input.closest("nav, .register-nav, div") || input.parentElement;
    if (!navBar || !navBar.parentElement) return;

    const root = document.createElement("section");
    root.id = "bici-quick-tile-root";
    navBar.parentElement.insertBefore(root, navBar);
    renderPanel(root);
    preloadSessionEmployeeId();
    installManualCartInteractionTracker();
    ensureMainWorldInlineEditHook();
  }

  // Wait for Lightspeed Register DOM to finish rendering and keep ZIP selector & legacy buttons synced.
  // Run pending edit-row handling synchronously inside observer before paint so tr.edit_row never flashes open.
  const observer = new MutationObserver(() => {
    if (pendingCustomPrice || pendingAutoCollapseZeroRow || (document.body && document.body.classList.contains("bici-suppress-auto-expand"))) {
      processPendingEditRows();
    }
    if (observerRafPending) return;
    observerRafPending = true;
    requestAnimationFrame(() => {
      observerRafPending = false;
      filterLocationSpecificTaxDiscounts();
      if (document.getElementById("transaction_discount_select")) {
        if (sessionStorage.getItem("bici_auto_apply_shop_use_19") === "1") {
          checkAndApplyBenchFleetDiscount();
        }
        return;
      }
      if (sessionStorage.getItem("bici_auto_finish_zero_sale") === "1") {
        checkAndApplyBenchFleetDiscount();
      }
      if (!document.getElementById("bici-quick-tile-root")) {
        const { input } = findRegisterSearchControls();
        if (input) {
          initQuickTileOverlay();
        }
      } else {
        processPendingEditRows();
        syncZipControlVisibility();
        syncLegacyButtonsVisibility();
        sanitizeZeroDollarLineEditors();
        checkAndApplyBenchFleetDiscount();
      }
    });
  });

  installManualCartInteractionTracker();
  ensureMainWorldInlineEditHook();
  observer.observe(document.documentElement, { childList: true, subtree: true });
  initQuickTileOverlay();
})();
