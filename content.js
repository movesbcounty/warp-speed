/**
 * Bici Centro — Quick-Tile Register Content Script (Lightspeed Retail R-Series)
 * Injects the 6-Tile Visual Register directly above the Lightspeed Register item bar
 * and drives native `#register_item_search` via verified Lightspeed System IDs.
 */

(function () {
  "use strict";

  if (document.getElementById("bici-quick-tile-root")) return;

  // Every button is wired to its exact, live Lightspeed Retail (R-Series) System ID
  // created and verified on Nov 17, 2026 (210000008162 through 210000008183 + top existing retail SKUs).
  const SUBMENUS = {
    labor: {
      title: "1. Service & Repair Labor (0% Tax — CA CDTFA Reg. 1546)",
      items: [
        { name: "Acoustic Bike Labor — 15 Min ($60/hr)", price: "$15.00", tax: "0% Tax", code: "210000008162", sku: "SVC-ACOUSTIC-15M" },
        { name: "Acoustic Bike Labor — 10 Min Min.", price: "$10.00", tax: "0% Tax", code: "210000008163", sku: "SVC-ACOUSTIC-10M" },
        { name: "Acoustic Bike — Flat Fix Labor", price: "$15.00", tax: "0% Tax", code: "210000008164", sku: "SVC-FLAT-FIX" },
        { name: "E-Bike / Cargo Bike Labor — 15 Min ($90/hr)", price: "$22.50", tax: "0% Tax", code: "210000008165", sku: "SVC-EBIKE-15M" },
        { name: "E-Bike / Cargo Bike Labor — 10 Min Min.", price: "$15.00", tax: "0% Tax", code: "210000008166", sku: "SVC-EBIKE-10M" },
        { name: "Custom Repair Labor (Enter $ Amount)", price: "Prompt", tax: "0% Tax", code: "210000007657", sku: "repair" }
      ]
    },
    diy: {
      title: "2. DIY Stand Time, Memberships & Donations (0% Tax)",
      items: [
        { name: "DIY Stand Time — 1 Hour", price: "$10.00", tax: "0% Tax", code: "210000008167", sku: "DIY-STAND-1HR" },
        { name: "DIY Stand Time — 30 Min", price: "$5.00", tax: "0% Tax", code: "210000008168", sku: "DIY-STAND-30M" },
        { name: "MOVE Membership", price: "Prompt", tax: "0% Tax", code: "210000000213", sku: "Membership" },
        { name: "Cash / Register Donation", price: "$5.00+", tax: "0% Tax", code: "210000000212", sku: "Donation" }
      ]
    },
    bikes: {
      title: "3. Used & Refurbished Bikes (Taxable Retail — Non-Inventory)",
      items: [
        { name: "Refurbished Adult Bike (Custom Price)", price: "Prompt", tax: "Taxable", code: "210000008169", sku: "BIKE-USED-ADULT" },
        { name: "Refurbished Youth Bike (Custom Price)", price: "Prompt", tax: "Taxable", code: "210000008170", sku: "BIKE-USED-YOUTH" },
        { name: "As-Is Project Bike (Custom Price)", price: "Prompt", tax: "Taxable", code: "210000008171", sku: "BIKE-AS-IS" },
        { name: "Legacy Used Bike ($75 Default)", price: "$75.00", tax: "Taxable", code: "210000005730", sku: "used bike" },
        { name: "Legacy As-Is Used Bike ($300 Default)", price: "$300.00", tax: "Taxable", code: "210000002624", sku: "As is Used Bike" }
      ]
    },
    usedParts: {
      title: "4. Used Parts — 5 Price Zones (Taxable · $0 Donated Cost)",
      items: [
        { name: "Zone 1: Used Wheels, Tires & Tubes", price: "Prompt", tax: "Taxable", code: "210000008172", sku: "USED-WHEELS-TIRES" },
        { name: "Zone 2: Used Drivetrain & Brakes", price: "Prompt", tax: "Taxable", code: "210000008173", sku: "USED-DRIVETRAIN-BRAKES" },
        { name: "Zone 3: Used Cockpit & Seating", price: "Prompt", tax: "Taxable", code: "210000008174", sku: "USED-COCKPIT-SEATING" },
        { name: "Zone 4: Used Frames & Forks", price: "Prompt", tax: "Taxable", code: "210000008175", sku: "USED-FRAMES-FORKS" },
        { name: "Zone 5: Small / Bin Hardware", price: "Prompt", tax: "Taxable", code: "210000008176", sku: "USED-SMALL-BIN" }
      ]
    },
    newParts: {
      title: "5. Quick Unboxed New Parts (Taxable · 4600 Retail COGS)",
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
      title: "6. Free Community Safety Gear Distribution ($0.00 — 0% Tax, Funder-Agnostic)",
      items: [
        { name: "Free Safety Light Set (Community Dist.)", price: "$0.00", tax: "0% Tax", code: "210000008177", sku: "DIST-SAFETY-LIGHTS" },
        { name: "Free Safety Helmet (Community Dist.)", price: "$0.00", tax: "0% Tax", code: "210000008178", sku: "DIST-SAFETY-HELMET" }
      ]
    },
    bench: {
      title: "7. Internal Bench & Fleet Work Log ($0.00 — 15-Min Blocks, 0% Tax)",
      items: [
        { name: "Floor Bike Refurbishment (15m Block)", price: "$0.00", tax: "0% Tax", code: "210000008179", sku: "BENCH-FLOOR-REFURB-15M" },
        { name: "Fleet Maint — Education South County (15m)", price: "$0.00", tax: "0% Tax", code: "210000008180", sku: "FLEET-EDU-SOUTH-15M" },
        { name: "Fleet Maint — Education North County (15m)", price: "$0.00", tax: "0% Tax", code: "210000008181", sku: "FLEET-EDU-NORTH-15M" },
        { name: "Fleet Maint — Education SYV (15m)", price: "$0.00", tax: "0% Tax", code: "210000008182", sku: "FLEET-EDU-SYV-15M" },
        { name: "Fleet Maint — Trishaw & Valet Fleet (15m)", price: "$0.00", tax: "0% Tax", code: "210000008183", sku: "FLEET-TRISHAW-VALET-15M" }
      ]
    }
  };

  let activeMenu = null;
  let isCollapsed = false;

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

  // Feed System ID into Lightspeed's item search bar
  function addSkuToLightspeedRegister(code, label, customSku) {
    const { input, searchBtn } = findRegisterSearchControls();
    const toast = document.getElementById("bici-qt-toast");

    if (!input) {
      if (toast) {
        toast.style.display = "block";
        toast.textContent = "Could not locate Lightspeed Item input box on this screen.";
      }
      return;
    }

    input.focus();
    input.value = code;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));

    if (searchBtn) {
      searchBtn.click();
    } else {
      const enterDown = new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true
      });
      input.dispatchEvent(enterDown);
    }

    if (toast) {
      toast.style.display = "block";
      toast.textContent = `Added "${label}" (System ID ${code} · ${customSku}) to Register.`;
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
            <div>
              <div class="bici-qt-tile-num">Tile 1 · 0% Tax</div>
              <div class="bici-qt-tile-title">Service & Repair Labor</div>
            </div>
            <div class="bici-qt-tile-desc">Acoustic ($60/hr) & E-Bike/Cargo ($90/hr) 15-min increments + Flat Fix</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-green" data-menu="diy">
            <div>
              <div class="bici-qt-tile-num">Tile 2 · 0% Tax</div>
              <div class="bici-qt-tile-title">DIY Stand Time & Memberships</div>
            </div>
            <div class="bici-qt-tile-desc">$10/hr & $5/30m DIY Stand Time, Memberships, and Cash Donations</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-amber" data-menu="bikes">
            <div>
              <div class="bici-qt-tile-num">Tile 3 · Taxable</div>
              <div class="bici-qt-tile-title">Used & Refurbished Bikes</div>
            </div>
            <div class="bici-qt-tile-desc">Adult Refurbished, Youth Refurbished & As-Is Project Bikes</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-purple" data-menu="usedParts">
            <div>
              <div class="bici-qt-tile-num">Tile 4 · Taxable</div>
              <div class="bici-qt-tile-title">Used Parts (5 Zones)</div>
            </div>
            <div class="bici-qt-tile-desc">Wheels/Tires, Drivetrain/Brakes, Cockpit/Seating, Frames/Forks &amp; Small Bin</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-indigo" data-menu="newParts">
            <div>
              <div class="bici-qt-tile-num">Tile 5 · Taxable (4600 COGS)</div>
              <div class="bici-qt-tile-title">Quick New Parts</div>
            </div>
            <div class="bici-qt-tile-desc">Top Unboxed Counter Staples: Tubes, Patch Kits, U-Locks, Retail Lights &amp; Cables</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-teal" data-menu="safety">
            <div>
              <div class="bici-qt-tile-num">Tile 6 · $0.00 / 0% Tax</div>
              <div class="bici-qt-tile-title">Community Safety Gear</div>
            </div>
            <div class="bici-qt-tile-desc">Funder-Agnostic Free Safety Helmet &amp; Light Set Distribution</div>
          </button>
          <button type="button" class="bici-qt-tile bici-theme-slate" data-menu="bench">
            <div>
              <div class="bici-qt-tile-num">Tile 7 · Internal Log</div>
              <div class="bici-qt-tile-title">Bench &amp; Fleet Work Log</div>
            </div>
            <div class="bici-qt-tile-desc">15-Min Blocks: Floor Bike Refurbishment, Edu Fleets (South/North/SYV) &amp; Trishaws</div>
          </button>
        </div>
      `;
    } else {
      const menu = SUBMENUS[activeMenu];
      const buttonsHtml = menu.items
        .map(
          (item) => `
          <button type="button" class="bici-qt-item-btn" data-sku="${item.code}" data-custom="${item.sku}" data-label="${item.name}">
            <div class="bici-qt-item-name">${item.name}</div>
            <div class="bici-qt-item-meta">
              <span class="bici-qt-price">${item.price}</span>
              <span class="bici-qt-tax-tag">${item.tax}</span>
            </div>
          </button>
        `
        )
        .join("");

      bodyHtml = `
        <div class="bici-qt-submenu-header">
          <div class="bici-qt-submenu-title">${menu.title}</div>
          <button type="button" class="bici-qt-btn-back" id="bici-qt-back-btn">← Back to Tile Home</button>
        </div>
        <div class="bici-qt-grid-items">
          ${buttonsHtml}
        </div>
      `;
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

    container.innerHTML = `
      <div class="bici-qt-header">
        <div class="bici-qt-brand">
          <span class="bici-qt-badge">Bici Quick-Tile v1.1</span>
          <div>
            <div class="bici-qt-title">Bici Centro Visual Register</div>
            <div class="bici-qt-subtitle">${isCollapsed ? "Collapsed — Standard Lightspeed View Active" : "100% Funder-Agnostic POS · Applies Discount Reasons via [Apply Discount]"}</div>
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
          <button type="button" class="bici-qt-btn-collapse" id="bici-qt-toggle-collapse">
            ${isCollapsed ? "Expand Quick-Tile View ▼" : "Collapse / Standard View ▲"}
          </button>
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
      toggleCollapseBtn.addEventListener("click", () => {
        isCollapsed = !isCollapsed;
        syncLegacyButtonsVisibility();
        renderPanel(container);
      });
    }

    syncLegacyButtonsVisibility();
    syncZipControlVisibility();

    const backBtn = container.querySelector("#bici-qt-back-btn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        activeMenu = null;
        renderPanel(container);
      });
    }

    container.querySelectorAll(".bici-qt-tile").forEach((tile) => {
      tile.addEventListener("click", () => {
        activeMenu = tile.getAttribute("data-menu");
        renderPanel(container);
      });
    });

    container.querySelectorAll(".bici-qt-item-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sku = btn.getAttribute("data-sku");
        const customSku = btn.getAttribute("data-custom");
        const label = btn.getAttribute("data-label");
        addSkuToLightspeedRegister(sku, label, customSku);
      });
    });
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
  }

  // Wait for Lightspeed Register DOM to finish rendering and keep ZIP selector & legacy buttons synced
  const observer = new MutationObserver(() => {
    if (!document.getElementById("bici-quick-tile-root")) {
      const { input } = findRegisterSearchControls();
      if (input) {
        initQuickTileOverlay();
      }
    } else {
      syncZipControlVisibility();
      syncLegacyButtonsVisibility();
    }
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });
  initQuickTileOverlay();
})();
