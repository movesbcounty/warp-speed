/**
 * Standalone CLI Unit Tests (`tests/unit_tests.js`)
 *
 * Runs directly in macOS JavaScriptCore (`jsc config.js core.js tests/unit_tests.js`)
 * with zero browser or DOM dependencies.
 */

(function (root) {
  "use strict";

  const ns = root.BiciWarpSpeed;
  if (!ns || !ns.CONFIG || !ns.DERIVED || !ns.Core) {
    throw new Error("BiciWarpSpeed CONFIG/DERIVED/Core failed to load before unit_tests.js");
  }

  const { CONFIG, DERIVED, Core } = ns;
  let assertions = 0;

  function assert(condition, message) {
    assertions++;
    if (!condition) {
      throw new Error("Assertion failed: " + message);
    }
  }

  function assertEqual(actual, expected, message) {
    assertions++;
    const aJson = JSON.stringify(actual);
    const eJson = JSON.stringify(expected);
    if (aJson !== eJson) {
      throw new Error(`Assertion failed (${message}): expected ${eJson}, got ${aJson}`);
    }
  }

  // 1. Config & Derived Lookup Integrity
  assertEqual(CONFIG.menuOrder.length, 7, "7 home tiles configured");
  const seenSystemIds = {};
  const seenSkus = {};
  const seenItemIds = {};
  let totalItems = 0;
  let mappedCustomItems = 0;
  let promptItems = 0;

  CONFIG.menuOrder.forEach((key) => {
    const menu = CONFIG.menus[key];
    assert(Boolean(menu && menu.title && menu.theme), `Menu ${key} has title & theme`);
    assert(Array.isArray(menu.items) && menu.items.length > 0, `Menu ${key} has items`);

    menu.items.forEach((item) => {
      totalItems++;
      assert(/^2100\d{8}$/.test(item.systemId), `Valid 12-digit System ID on ${item.name}`);
      assert(!seenSystemIds[item.systemId], `Unique System ID ${item.systemId}`);
      seenSystemIds[item.systemId] = true;

      assert(Boolean(item.sku), `Non-empty SKU on ${item.name}`);
      assert(!seenSkus[item.sku], `Unique SKU ${item.sku}`);
      seenSkus[item.sku] = true;

      if (item.itemId !== null && item.itemId !== undefined) {
        mappedCustomItems++;
        assert(/^\d+$/.test(String(item.itemId)), `Numeric Item ID on ${item.name}`);
        assert(!seenItemIds[item.itemId], `Unique Item ID ${item.itemId}`);
        seenItemIds[item.itemId] = true;
      }

      if (item.promptPrice) {
        promptItems++;
        assertEqual(item.unitPrice, 0, `Prompt item ${item.name} has $0 default price`);
        assert(Array.isArray(item.presets) && item.presets.length >= 4, `Prompt item ${item.name} has presets`);
        for (let i = 0; i < item.presets.length; i++) {
          assert(item.presets[i] > 0, `Positive preset on ${item.name}`);
          if (i > 0) {
            assert(item.presets[i] > item.presets[i - 1], `Ascending presets on ${item.name}`);
          }
        }
      }
    });
  });

  assertEqual(totalItems, 30, "Total 30 items across 7 tiles (23 custom + 7 retail staples)");
  assertEqual(mappedCustomItems, 23, "23 custom Non-Inventory SKUs mapped to internal Item IDs");
  assertEqual(promptItems, 10, "10 custom-price prompt items");
  assertEqual(Object.keys(DERIVED.systemIdToItemId).length, 23, "Derived systemIdToItemId map has 23 entries");
  assert(DERIVED.safetyDescriptions.includes("free helmet"), "Derived safetyDescriptions includes UI name");
  assert(
    DERIVED.fleetDescriptions.includes("bench work - floor bike refurbishment") &&
      DERIVED.fleetDescriptions.includes("fleet maint - cwa trishaw fleet"),
    "Derived fleetDescriptions includes Floor Bike Refurbishment and Lightspeed fleet descriptions"
  );
  assert(DERIVED.hidePriceDescriptions.includes("free light set"), "Derived hidePriceDescriptions includes Tile 6");
  assert(
    DERIVED.hidePriceDescriptions.includes("fleet maint - education south county"),
    "Derived hidePriceDescriptions includes Tile 7"
  );
  assert(
    DERIVED.hideQtyDescriptions.includes("fleet maint - education south county"),
    "Derived hideQtyDescriptions includes Tile 7"
  );
  assert(!DERIVED.hideQtyDescriptions.includes("free light set"), "Tile 6 keeps Qty visible");
  assertEqual(DERIVED.allowedWalkInZips.length, 18, "Derived allowedWalkInZips has all 18 configured ZIPs");
  assertEqual(Object.keys(DERIVED.zipToCustomerId).length, 18, "All 18 Walk-In ZIPs mapped to direct Lightspeed customerIds");
  assertEqual(DERIVED.zipToCustomerId["93101"], "8828", "93101 mapped to Customer ID 8828");
  assertEqual(DERIVED.zipToCustomerId["93103"], "8829", "93103 mapped to Customer ID 8829");
  assertEqual(DERIVED.zipToCustomerId["00000"], "8845", "00000 mapped to Customer ID 8845");
  assertEqual(DERIVED.promptPriceSpecs.length, 10, "Derived promptPriceSpecs covers all 10 promptPrice SKUs");
  assert(
    DERIVED.fleetConflictDescriptions.includes("cash / register donation") &&
      DERIVED.fleetConflictDescriptions.includes("labor - flat fix") &&
      DERIVED.fleetConflictDescriptions.includes("free helmet") &&
      !DERIVED.fleetConflictDescriptions.includes("repair"),
    "Derived fleetConflictDescriptions includes Labor/DIY/Donations/Safety without broad 'repair' alias"
  );
  assertEqual(DERIVED.timedSpecsByDesc.length, 4, "3 active timed items + 1 legacy stand time spec");

  // 1B. Operating Modes & Option 2 Staged Custom Menus Parity
  assertEqual(
    CONFIG.operatingModes.options.map((o) => o.id),
    ["full", "safe", "off"],
    "3 operating modes configured in order (full, safe, off)"
  );
  assertEqual(Core.normalizeOperatingMode("SAFE"), "safe", "Normalizes SAFE -> safe");
  assertEqual(Core.normalizeOperatingMode("off"), "off", "Normalizes off -> off");
  assertEqual(Core.normalizeOperatingMode("full"), "full", "Normalizes full -> full");
  assertEqual(Core.normalizeOperatingMode("unknown"), "full", "Defaults unknown mode -> full");
  assertEqual(Core.normalizeOperatingMode(null), "full", "Defaults null mode -> full");

  const cm = CONFIG.backOfficeReference.customMenus;
  assertEqual(cm.status, "staged_not_installed", "Option 2 Custom Menus marked staged_not_installed");
  assertEqual(cm.submenus.length, 7, "Option 2 defines all 7 submenus");
  let option2ItemCount = 0;
  cm.submenus.forEach((sub, idx) => {
    const expectedKey = CONFIG.menuOrder[idx];
    assertEqual(sub.menuKey, expectedKey, `Option 2 submenu ${idx + 1} matches menuOrder ${expectedKey}`);
    assertEqual(sub.sortOrder, 4 + idx, `Option 2 submenu ${sub.toolbarTitle} has Sort Order ${4 + idx}`);
    const expectedSysIds = CONFIG.menus[expectedKey].items.map((it) => it.systemId);
    assertEqual(sub.buttonSystemIds, expectedSysIds, `Option 2 ${sub.toolbarTitle} matches exact SKU list in CONFIG.menus`);
    assert(
      DERIVED.legacyCustomButtonLabels.includes(sub.toolbarTitle.toLowerCase()),
      `Option 2 toolbar button '${sub.toolbarTitle}' auto-hidden when Full Mode is expanded`
    );
    option2ItemCount += sub.buttonSystemIds.length;
  });
  assertEqual(option2ItemCount, 30, "Option 2 covers all 30 active SKUs");

  // Check unique 5-digit ZIPs
  const allZips = CONFIG.zipCapture.southCounty.items
    .concat(CONFIG.zipCapture.northCounty.items)
    .concat([CONFIG.zipCapture.outOfArea]);
  assertEqual(allZips.length, 18, "18 configured Walk-In ZIP buttons");
  const seenZips = {};
  allZips.forEach((z) => {
    assert(/^\d{5}$/.test(z.zip), `5-digit ZIP ${z.zip}`);
    assert(!seenZips[z.zip], `Unique ZIP ${z.zip}`);
    seenZips[z.zip] = true;
  });

  // 2. HTML Escaping & Formatting
  assertEqual(
    Core.escapeHtml(`Bikes & "Parts" <$5> 'ok'`),
    "Bikes &amp; &quot;Parts&quot; &lt;$5&gt; &#39;ok&#39;",
    "escapeHtml escapes all 5 special HTML characters"
  );
  assertEqual(Core.escapeHtml(null), "", "escapeHtml handles null");
  assertEqual(Core.formatCurrency(48.5), "$48.50", "formatCurrency formats non-zero cents to 2 decimals");
  assertEqual(Core.formatCurrency(5.98), "$5.98", "formatCurrency preserves .98 cents");
  assertEqual(Core.formatCurrency(10), "$10", "formatCurrency drops trailing .00 on whole dollars");
  assertEqual(Core.formatCurrency(0), "$0", "formatCurrency formats zero as $0");
  assertEqual(Core.formatSelectedDuration(3, 10), "30 Min", "3 x 10m = 30 Min");
  assertEqual(Core.formatSelectedDuration(6, 10), "1 Hour", "6 x 10m = 1 Hour");
  assertEqual(Core.formatSelectedDuration(9, 10), "1.5 Hours", "9 x 10m = 1.5 Hours");
  assertEqual(Core.formatTimedItemDurationBadge(3, 10, "10m"), "× 10m = 30 mins", "Badge < 60m");
  assertEqual(Core.formatTimedItemDurationBadge(6, 10, "10m"), "× 10m = 1 hr (60 mins)", "Badge = 60m");
  assertEqual(Core.formatTimedItemDurationBadge(9, 10, "10m"), "× 10m = 1 hr 30m (90 mins)", "Badge = 90m");

  // 3. Price Sanitizer, Keystroke Blocker & Validator
  assertEqual(Core.sanitizePriceInput("$48.50abc.99"), "48.50", "Strips currency/alpha/second dot/extra decimals");
  assertEqual(Core.sanitizePriceInput("..759"), ".75", "Leading multiple dots sanitized to .75");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", "a", 5, 5, {}), false, "Blocks alpha key");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", ".", 5, 5, {}), false, "Blocks second dot");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", "9", 5, 5, {}), false, "Blocks 3rd decimal digit");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", "9", 3, 5, {}), true, "Allows overwriting selected decimals");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", "1", 0, 0, {}), true, "Allows prepending integer digit");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", "Backspace", 5, 5, {}), true, "Allows Backspace");
  assertEqual(Core.isAllowedPriceKeystroke("48.50", "v", 5, 5, { metaKey: true }), true, "Allows Cmd+V");

  assertEqual(Core.parseValidCustomPrice("0", 25000).valid, false, "Rejects $0.00");
  assertEqual(Core.parseValidCustomPrice("-5", 25000).valid, false, "Rejects negative");
  assertEqual(Core.parseValidCustomPrice("25000.01", 25000).valid, false, "Rejects > max");
  assertEqual(Core.parseValidCustomPrice(".5", 25000).formatted, "0.50", "Accepts .5 as 0.50");
  assertEqual(Core.parseValidCustomPrice("$1,250.5", 25000).formatted, "1250.50", "Accepts formatted $1,250.5");

  // 4. ZIP Validation & Location Group Ordering
  assertEqual(Core.parseValidZipCode("9310", 5, DERIVED.allowedWalkInZips).valid, false, "Rejects 4-digit ZIP");
  assertEqual(
    Core.parseValidZipCode("99999", 5, DERIVED.allowedWalkInZips).valid,
    false,
    "Rejects unprovisioned 5-digit ZIP outside allowlist"
  );
  assertEqual(
    Core.parseValidZipCode("00000", 5, DERIVED.allowedWalkInZips),
    { valid: true, zip: "00000" },
    "Accepts 00000 visitor ZIP"
  );
  assertEqual(
    CONFIG.zipCapture.southCounty.items.map((z) => z.zip),
    ["93013", "93101", "93103", "93105", "93108", "93109", "93110", "93111", "93117"],
    "South County ZIPs sorted in ascending numerical order"
  );
  assertEqual(
    CONFIG.zipCapture.northCounty.items.map((z) => z.zip),
    ["93427", "93434", "93436", "93454", "93455", "93458", "93460", "93463"],
    "North County & SYV ZIPs sorted in ascending numerical order"
  );
  assertEqual(
    Core.getOrderedZipGroups(true, CONFIG.zipCapture)[0].items[0].zip,
    "93427",
    "North County orders North County group first (starting with ascending 93427)"
  );
  assertEqual(
    Core.getOrderedZipGroups(false, CONFIG.zipCapture)[0].items[0].zip,
    "93013",
    "South County orders South County group first (starting with ascending 93013)"
  );
  assertEqual(
    Core.extractWalkInZipFromCustomerText("WALK-IN ZIP 93109 ANONYMOUS ZIP"),
    "93109",
    "Matches live Lightspeed register header format without comma"
  );
  assertEqual(
    Core.extractWalkInZipFromCustomerText("Walk-In, ZIP 93101"),
    "93101",
    "Matches comma-separated Walk-In, ZIP format"
  );
  assertEqual(
    Core.extractWalkInZipFromCustomerText("JANE DOE"),
    "",
    "Returns empty string for named customer"
  );
  assertEqual(Core.formatSidebarZipButtonLabel(true, "", false), "Select ZIP", "Unattached label is Select ZIP");
  assertEqual(
    Core.formatSidebarZipButtonLabel(true, "", true),
    "No ZIP (Fleet Use)",
    "Fleet checkout disables ZIP with No ZIP (Fleet Use) label"
  );
  assertEqual(Core.formatSidebarZipButtonLabel(false, "93101", false), "✓ ZIP 93101", "Attached Walk-In ZIP shows ✓ ZIP 93101");
  assertEqual(Core.formatSidebarZipButtonLabel(false, "", false), "✓ Customer Set", "Attached named customer shows ✓ Customer Set");

  // 5. Expiring Session Token & Subtotal/Total Boundary Safety
  const tok = Core.createExpiringToken(1000, 8000);
  assertEqual(Core.isExpiringTokenFresh(tok, 8999), true, "Token fresh within 8s TTL");
  assertEqual(Core.isExpiringTokenFresh(tok, 9001), false, "Token rejected once 8s TTL expires");
  assertEqual(Core.isExpiringTokenFresh("1", 1000), false, "Legacy bare '1' flag rejected");
  assertEqual(Core.isExpiringTokenFresh(null, 1000), false, "Null token rejected");

  assertEqual(
    Core.extractTotalDollarsFromText("Subtotal $5.98\nDiscounts -$5.98\nTotal $0.00"),
    { found: true, total: 0 },
    "extractTotalDollarsFromText ignores Subtotal $5.98 and reads final Total $0.00"
  );
  assertEqual(
    Core.extractTotalDollarsFromText("Subtotal $100.00\nTax $9.25\nTotal: $1,009.25"),
    { found: true, total: 1009.25 },
    "extractTotalDollarsFromText parses comma-formatted Total"
  );
  assertEqual(
    Core.extractTotalDollarsFromText("Subtotal $25.00"),
    { found: false, total: 0 },
    "extractTotalDollarsFromText does not match Subtotal alone"
  );
  assertEqual(
    Core.hasPositivePaymentBalance("Subtotal: $5.98\nDiscounts: -$5.98\nTotal: $0.00\nBalance: $0.00", 0.001),
    false,
    "hasPositivePaymentBalance returns false on 100%-discounted Fleet checkout ($0.00 Total despite $5.98 Subtotal)"
  );
  assertEqual(
    Core.hasPositivePaymentBalance("Subtotal: $200.00\nTotal: $200.00\nBalance: $200.00", 0.001),
    true,
    "hasPositivePaymentBalance returns true on paid $200.00 screen"
  );

  // 6. Payment Lock & Banner Truth Table (14 states including Section B Guards #1, #2, #3)
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: false,
      hasSafetyItem: false,
      currentTotal: 0
    }),
    { lockPaymentButtons: true, disableSidebarZip: false, bannerMode: "hidden", lockReason: "missing_zip" },
    "Empty cart without customer locks payment"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: false,
      hasSafetyItem: false,
      currentTotal: 35
    }),
    { lockPaymentButtons: true, disableSidebarZip: false, bannerMode: "hidden", lockReason: "missing_zip" },
    "Paid cart without customer locks payment"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasFleetItem: false,
      hasSafetyItem: false,
      currentTotal: 35
    }),
    { lockPaymentButtons: false, disableSidebarZip: true, bannerMode: "hidden", lockReason: "none" },
    "Paid cart with customer unlocks payment"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: false,
      hasSafetyItem: true,
      currentTotal: 0
    }),
    { lockPaymentButtons: true, disableSidebarZip: false, bannerMode: "safetyNeedsZip", lockReason: "missing_zip" },
    "Free Safety Gear without customer requires ZIP"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasFleetItem: false,
      hasSafetyItem: true,
      currentTotal: 0
    }),
    { lockPaymentButtons: false, disableSidebarZip: true, bannerMode: "safetyReadyZero", lockReason: "none" },
    "Free Safety Gear with customer unlocks 1-click completion"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasFleetItem: false,
      hasSafetyItem: true,
      currentTotal: 25
    }),
    { lockPaymentButtons: false, disableSidebarZip: true, bannerMode: "hidden", lockReason: "none" },
    "Safety Gear + $25 paid item hides $0 banner so paid checkout proceeds normally"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: true,
      hasSafetyItem: false,
      currentTotal: 0
    }),
    { lockPaymentButtons: false, disableSidebarZip: true, bannerMode: "fleetReadyZero", lockReason: "none" },
    "Internal $0 Fleet Parts checkout unlocks without ZIP and disables Select ZIP"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: true,
      hasSafetyItem: false,
      currentTotal: 5.98
    }),
    { lockPaymentButtons: true, disableSidebarZip: true, bannerMode: "fleetNeedsDiscount", lockReason: "fleet_needs_discount" },
    "Fleet Parts + unzeroed retail part prompts 100% discount, locks payment, and disables Select ZIP"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasFleetItem: true,
      hasSafetyItem: false,
      currentTotal: 150
    }),
    { lockPaymentButtons: true, disableSidebarZip: true, bannerMode: "fleetHasCustomerConflict", lockReason: "fleet_has_customer" },
    "Guard #1: Fleet Parts with attached customer/ZIP locks payment and blocks 100% discount button"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: true,
      hasSafetyItem: true,
      hasFleetIncompatibleItem: true,
      currentTotal: 0
    }),
    { lockPaymentButtons: true, disableSidebarZip: true, bannerMode: "fleetIncompatibleItemConflict", lockReason: "fleet_incompatible_mix" },
    "Guard #2a: Mixed Fleet + Safety Gear blocks checkout with incompatible-item conflict"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasFleetItem: true,
      hasSafetyItem: false,
      hasFleetIncompatibleItem: true,
      currentTotal: 5
    }),
    { lockPaymentButtons: true, disableSidebarZip: true, bannerMode: "fleetIncompatibleItemConflict", lockReason: "fleet_incompatible_mix" },
    "Guard #2b: Mixed Fleet + Cash Donation blocks 100% Fleet write-off"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      unpricedPromptItemName: "Refurbished Adult Bike",
      hasPendingCustomPrice: false,
      currentTotal: 0
    }),
    { lockPaymentButtons: true, disableSidebarZip: true, bannerMode: "unpricedPromptItem", lockReason: "unpriced_item" },
    "Guard #3a: Unpriced prompt-price item locks payment and shows warning banner"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      unpricedPromptItemName: "Refurbished Adult Bike",
      hasPendingCustomPrice: true,
      currentTotal: 0
    }),
    { lockPaymentButtons: true, disableSidebarZip: false, bannerMode: "hidden", lockReason: "unpriced_item" },
    "Guard #3b: While pendingCustomPrice is actively saving, locks payment without flashing error banner"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: true,
      customerMissing: true,
      hasFleetItem: false,
      hasSafetyItem: true,
      currentTotal: 0
    }),
    { lockPaymentButtons: false, disableSidebarZip: false, bannerMode: "hidden", lockReason: "none" },
    "Collapsed mode completely unlocks native Lightspeed controls"
  );

  const passMsg = `[PASS] unit_tests.js passed all ${assertions} assertions.`;
  if (typeof print === "function") {
    print(passMsg);
  } else if (typeof console !== "undefined" && typeof console.log === "function") {
    console.log(passMsg);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
