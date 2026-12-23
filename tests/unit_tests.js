/**
 * Standalone CLI Unit Tests (`tests/unit_tests.js`)
 *
 * Runs directly in macOS JavaScriptCore (`jsc config.js core.js tests/unit_tests.js`)
 * or Node.js with zero browser or DOM dependencies.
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
  assertEqual(CONFIG.menuOrder.length, 5, "5 home tiles configured");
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

      if (key === "bikes" || key === "usedParts" || key === "newParts") {
        assert(
          !/^(?:Used|New)\s+/i.test(item.name) && !/\bNew Part$/i.test(item.name),
          `Button label '${item.name}' in ${key} omits redundant Used/New prefix (tile header provides category context)`
        );
      }
      if (key === "bikes") {
        assert(/^Used Bike - /.test(item.lsDescription), `Used Bikes item ${item.sku} keeps 'Used Bike - ' in cart`);
      } else if (key === "usedParts") {
        assert(/^Used Part - /.test(item.lsDescription), `Used Parts item ${item.sku} keeps 'Used Part - ' in cart`);
      } else if (key === "newParts" && item.isFallbackItem) {
        assert(/^New Part - /.test(item.lsDescription), `Fallback new part ${item.sku} keeps 'New Part - ' in cart`);
      }

      if (item.promptPrice) {
        promptItems++;
        assertEqual(item.unitPrice, 0, `Prompt item ${item.name} has $0 default price`);
        assert(Array.isArray(item.presets), `Prompt item ${item.name} has presets array`);
        if (item.notePrompt) {
          assertEqual(item.presets.length, 0, `Note-prompt item ${item.name} uses streamlined Option A (0 presets)`);
        } else {
          assert(item.presets.length >= 4, `Prompt item ${item.name} has presets`);
          for (let i = 0; i < item.presets.length; i++) {
            assert(item.presets[i] > 0, `Positive preset on ${item.name}`);
            if (i > 0) {
              assert(item.presets[i] > item.presets[i - 1], `Ascending presets on ${item.name}`);
            }
          }
        }
      }
    });
  });

  assertEqual(totalItems, 24, "Total 24 items across 5 tiles (17 custom Non-Inventory + 7 retail staples)");
  assertEqual(
    DERIVED.itemBySystemId["210000000745"].unitPrice,
    4.0,
    "Brake Housing (per ft) badge price synced to $4.00 Lightspeed catalog price"
  );
  assertEqual(mappedCustomItems, 17, "17 custom Non-Inventory SKUs mapped to internal Item IDs");
  assertEqual(promptItems, 13, "13 custom-price prompt items");
  assertEqual(Object.keys(DERIVED.systemIdToItemId).length, 17, "Derived systemIdToItemId map has 17 entries");
  assertEqual(DERIVED.allowedWalkInZips.length, 18, "Derived allowedWalkInZips has all 18 configured ZIPs");
  assertEqual(Object.keys(DERIVED.zipToCustomerId).length, 18, "All 18 Walk-In ZIPs mapped to direct Lightspeed customerIds");
  assertEqual(DERIVED.zipToCustomerId["93101"], "8828", "93101 mapped to Customer ID 8828");
  assertEqual(DERIVED.zipToCustomerId["93103"], "8829", "93103 mapped to Customer ID 8829");
  assertEqual(DERIVED.zipToCustomerId["00000"], "8845", "00000 mapped to Customer ID 8845");
  assertEqual(
    CONFIG.legacyButtons.sharedCustomerProtectedButtonIds,
    ["customerEditButton", "customerNoteButton", "customerShipButton"],
    "Shared customer guard protects Edit, Note, and Ship buttons"
  );
  assert(
    !CONFIG.legacyButtons.sharedCustomerProtectedButtonIds.includes("customerRemoveButton"),
    "Shared customer guard never disables Remove button"
  );
  assertEqual(DERIVED.sharedCustomerIds.length, 21, "21 shared system customer IDs (18 Walk-In ZIPs + 3 Internal Fleets)");
  assert(
    ["8828", "8845", "8850", "8851", "8856"].every((id) => DERIVED.sharedCustomerIds.includes(id)),
    "sharedCustomerIds includes representative Walk-In ZIP and Internal Fleet IDs"
  );
  assertEqual(
    DERIVED.fleetByKey.shopFloor,
    {
      key: "shopFloor",
      label: "Shop Floor Bike",
      searchQuery: "Fleet - Shop Floor Bikes",
      customerId: "8856"
    },
    "Shop Floor Bike quick-picker entry mapped to Customer ID 8856"
  );
  assertEqual(
    DERIVED.fleetByKey.education,
    {
      key: "education",
      label: "Education Fleet",
      searchQuery: "Fleet - Education",
      customerId: "8850"
    },
    "Education Fleet quick-picker entry mapped to Customer ID 8850"
  );
  assertEqual(
    DERIVED.fleetByKey.cwa,
    {
      key: "cwa",
      label: "CWA Trishaws",
      searchQuery: "Fleet - CWA Trishaws",
      customerId: "8851"
    },
    "CWA Trishaws quick-picker entry mapped to Customer ID 8851"
  );
  assertEqual(DERIVED.promptPriceSpecs.length, 13, "Derived promptPriceSpecs covers all 13 promptPrice SKUs");
  assert(
    DERIVED.fleetConflictDescriptions.includes("cash / register donation") &&
      DERIVED.fleetConflictDescriptions.includes("diy stand time - 30 min") &&
      !DERIVED.fleetConflictDescriptions.includes("labor - acoustic bike (10 min)") &&
      !DERIVED.fleetConflictDescriptions.includes("repair"),
    "Derived fleetConflictDescriptions blocks DIY Stand Time & Donations while allowing Repair Labor on Fleet tickets"
  );
  assertEqual(DERIVED.timedSpecsByDesc.length, 4, "3 active timed items + 1 legacy stand time spec");
  assertEqual(
    CONFIG.backOfficeReference.discounts.length,
    9,
    "9 active BackOffice discounts (4-step Community Access ladder + Staff/Volunteer 50%)"
  );
  assertEqual(
    CONFIG.backOfficeReference.discounts.map((d) => d.discountId),
    ["23", "16", "22", "15", "4", "10", "13", "20", "19"],
    "CONFIG.backOfficeReference.discounts ordered in logical register dropdown priority"
  );

  // Verify exact register dropdown sorting from Lightspeed's raw ASCII order
  const scrambledAsciiOptions = [
    { value: "0", text: "None / Clear All" },
    { value: "10", text: "10% off Promotion" },
    { value: "15", text: "Community Access - 100%" },
    { value: "23", text: "Community Access - 25%" },
    { value: "16", text: "Community Access - 50%" },
    { value: "22", text: "Community Access - 75%" },
    { value: "13", text: "Exact Amount - Tax Discount (SB)" },
    { value: "20", text: "Exact Amount - Tax Discount (SM)" },
    { value: "19", text: "Shop / Fleet Use - 100%" },
    { value: "4", text: "Staff / Volunteer - 50%" },
    { value: "99", text: "Summer Camp Partner - 15%" }
  ];
  const sortedOptionValues = scrambledAsciiOptions
    .map((o, idx) => ({
      value: o.value,
      idx,
      rank: Core.getDiscountOptionSortRank(
        o.value,
        o.text,
        DERIVED.discountRankById,
        DERIVED.discountRankByName
      )
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
    .map((x) => x.value);
  assertEqual(
    sortedOptionValues,
    ["0", "23", "16", "22", "15", "4", "10", "13", "20", "99", "19"],
    "Sorts Lightspeed ASCII discount options into None -> 25%..100% -> Staff 50% -> 10% Promo -> Exact Tax -> unknown -> Fleet 100%"
  );
  assertEqual(
    Core.getDiscountOptionSortRank("unknown_id", "Community Access - 25%", {}, DERIVED.discountRankByName),
    1,
    "Falls back to normalized discount name rank when option value ID is unmapped"
  );
  assertEqual(
    CONFIG.backOfficeReference.internalFleetCustomerType.customerTypeId,
    "13",
    "Internal Fleet Customer Type ID 13 recorded in BackOffice reference"
  );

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

  // 1C. Shared Cross-Browser Operating-Mode Storage Engine (`Core.readStoredOperatingMode` / `write` / `subscribe`)
  (function testOperatingModeStorageBackends() {
    const key = CONFIG.storageKeys.operatingMode;

    // (a) Chrome callback backend
    const chromeData = { [key]: "SAFE" };
    let chromeChangeHandler = null;
    const chromeEnv = {
      chrome: {
        storage: {
          local: {
            get: (keys, cb) => cb({ [keys[0]]: chromeData[keys[0]] }),
            set: (obj, cb) => {
              Object.assign(chromeData, obj);
              if (cb) cb();
            }
          },
          onChanged: {
            addListener: (fn) => {
              chromeChangeHandler = fn;
            }
          }
        }
      }
    };
    let readChromeVal = null;
    Core.readStoredOperatingMode(key, "full", (val) => {
      readChromeVal = val;
    }, chromeEnv);
    assertEqual(readChromeVal, "safe", "readStoredOperatingMode normalizes chrome.storage.local callback value");

    let savedChromeVal = null;
    Core.writeStoredOperatingMode(key, "OFF", (saved) => {
      savedChromeVal = saved;
    }, chromeEnv);
    assertEqual(savedChromeVal, "off", "writeStoredOperatingMode normalizes & persists to chrome.storage.local");
    assertEqual(chromeData[key], "off", "chrome.storage.local backing map updated to off");

    let observedChromeMode = null;
    Core.subscribeOperatingModeChanges(key, (m) => {
      observedChromeMode = m;
    }, chromeEnv);
    chromeChangeHandler({ [key]: { newValue: "SAFE" } }, "sync");
    assertEqual(observedChromeMode, null, "Ignores non-local storage area changes");
    chromeChangeHandler({ [key]: { newValue: "SAFE" } }, "local");
    assertEqual(observedChromeMode, "safe", "Notifies normalized mode on local area change");

    // (b) Firefox Promise backend (synchronous thenable stub for deterministic CLI assertion)
    const fxData = { [key]: "off" };
    const syncThenable = (val) => ({
      then: (onOk) => {
        onOk(val);
      }
    });
    const fxEnv = {
      browser: {
        storage: {
          local: {
            get: (keys) => syncThenable({ [keys[0]]: fxData[keys[0]] }),
            set: (obj) => {
              Object.assign(fxData, obj);
              return syncThenable(undefined);
            }
          }
        }
      }
    };
    let readFxVal = null;
    Core.readStoredOperatingMode(key, "full", (val) => {
      readFxVal = val;
    }, fxEnv);
    assertEqual(readFxVal, "off", "readStoredOperatingMode reads Firefox browser.storage.local Promise");
    Core.writeStoredOperatingMode(key, "safe", () => {}, fxEnv);
    assertEqual(fxData[key], "safe", "writeStoredOperatingMode writes Firefox browser.storage.local Promise");

    // (c) localStorage fallback + window storage event listener
    const lsData = {};
    let winStorageHandler = null;
    const localEnv = {
      localStorage: {
        getItem: (k) => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
        setItem: (k, v) => {
          lsData[k] = String(v);
        }
      },
      addEventListener: (evName, fn) => {
        if (evName === "storage") winStorageHandler = fn;
      }
    };
    let defaultFallbackVal = null;
    Core.readStoredOperatingMode(key, "full", (val) => {
      defaultFallbackVal = val;
    }, localEnv);
    assertEqual(defaultFallbackVal, "full", "Falls back to defaultMode when localStorage key is unset");
    Core.writeStoredOperatingMode(key, "safe", () => {}, localEnv);
    assertEqual(lsData[key], "safe", "Writes to localStorage when WebExtensions storage is absent");
    let observedWinStorage = null;
    Core.subscribeOperatingModeChanges(key, (m) => {
      observedWinStorage = m;
    }, localEnv);
    winStorageHandler({ key, newValue: "off" });
    assertEqual(observedWinStorage, "off", "Receives window storage event fallback updates");
  })();

  const cm = CONFIG.backOfficeReference.customMenus;
  assertEqual(cm.status, "staged_not_installed", "Option 2 Custom Menus marked staged_not_installed");
  assertEqual(cm.submenus.length, 5, "Option 2 defines all 5 submenus");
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
  assertEqual(option2ItemCount, 24, "Option 2 covers all 24 active SKUs");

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

  assertEqual(Core.resolvePromptSubmission("0", 25000).valid, false, "Rejects $0.00");
  assertEqual(Core.resolvePromptSubmission("-5", 25000).valid, false, "Rejects negative");
  assertEqual(Core.resolvePromptSubmission("25000.01", 25000).valid, false, "Rejects > max");
  assertEqual(Core.resolvePromptSubmission(".5", 25000).salePriceStr, "0.50", "Accepts .5 as 0.50");
  assertEqual(Core.resolvePromptSubmission("$1,250.5", 25000).salePriceStr, "1250.50", "Accepts formatted $1,250.5");

  // 3B. Fixed Co-Pay Referral Bike Tag-Price Resolution (`resolvePromptSubmission`)
  assertEqual(
    Core.resolvePromptSubmission("175", 25000, undefined),
    { valid: true, salePriceStr: "175.00", noteStr: "", errorMessage: "" },
    "Standard prompt item resolves directly to entered price with empty note"
  );
  assertEqual(
    Core.resolvePromptSubmission("175", 25000, 50.0),
    {
      valid: true,
      salePriceStr: "50.00",
      noteStr: "Original Tag: $175.00 | Referral Subsidy: $125.00",
      errorMessage: ""
    },
    "Referral Bike ($50 co-pay) resolves $175 tag preset to $50.00 sale price + $125.00 subsidy note"
  );
  assertEqual(
    Core.resolvePromptSubmission("162.50", 25000, 50.0),
    {
      valid: true,
      salePriceStr: "50.00",
      noteStr: "Original Tag: $162.50 | Referral Subsidy: $112.50",
      errorMessage: ""
    },
    "Referral Bike ($50 co-pay) resolves non-preset numeric input $162.50 to $50.00 + $112.50 subsidy note"
  );
  assertEqual(
    Core.resolvePromptSubmission("50", 25000, 50.0),
    {
      valid: true,
      salePriceStr: "50.00",
      noteStr: "Original Tag: $50.00 | Referral Subsidy: $0.00",
      errorMessage: ""
    },
    "Referral Bike ($50 co-pay) accepts exact $50.00 tag value with $0.00 subsidy"
  );
  assertEqual(
    Core.resolvePromptSubmission("35", 25000, 50.0).valid,
    false,
    "Referral Bike ($50 co-pay) rejects tag value below $50 floor"
  );
  assertEqual(
    Core.resolvePromptSubmission("0", 25000, 50.0).valid,
    false,
    "Referral Bike ($50 co-pay) rejects $0 tag value"
  );

  // 3C. Streamlined Option A Optional & Required Note Prompts (`resolvePromptSubmission` with `noteOptions`)
  assertEqual(
    Core.resolvePromptSubmission("28", 25000, undefined, { rawNote: "", required: false, maxLength: 140 }),
    { valid: true, salePriceStr: "28.00", noteStr: "", errorMessage: "" },
    "Used Accessories & Misc allows empty optional note"
  );
  assertEqual(
    Core.resolvePromptSubmission("28.5", 25000, undefined, {
      rawNote: "  Ortlieb   rear panniers \n ",
      required: false,
      maxLength: 140
    }),
    { valid: true, salePriceStr: "28.50", noteStr: "Ortlieb rear panniers", errorMessage: "" },
    "Used Accessories & Misc sanitizes and trims optional note"
  );
  assertEqual(
    Core.resolvePromptSubmission("19.99", 25000, undefined, {
      rawNote: "  ",
      required: true,
      minLength: 3,
      maxLength: 140
    }).valid,
    false,
    "Unlisted New Part rejects blank required description"
  );
  assertEqual(
    Core.resolvePromptSubmission("19.99", 25000, undefined, {
      rawNote: "ab",
      required: true,
      minLength: 3,
      maxLength: 140
    }).valid,
    false,
    "Unlisted New Part rejects < 3-char required description"
  );
  assertEqual(
    Core.resolvePromptSubmission("19.99", 25000, undefined, {
      rawNote: "---",
      required: true,
      minLength: 3,
      maxLength: 140
    }).valid,
    false,
    "Unlisted New Part rejects punctuation-only description"
  );
  assertEqual(
    Core.resolvePromptSubmission("0", 25000, undefined, {
      rawNote: "Bell youth helmet",
      required: true,
      minLength: 3,
      maxLength: 140
    }).valid,
    false,
    "Unlisted New Part still rejects $0.00 price when description is valid"
  );
  assertEqual(
    Core.resolvePromptSubmission("19.99", 25000, undefined, {
      rawNote: "Bell youth helmet",
      required: true,
      minLength: 3,
      maxLength: 140
    }),
    { valid: true, salePriceStr: "19.99", noteStr: "Bell youth helmet", errorMessage: "" },
    "Unlisted New Part resolves exact price and required item description"
  );

  // 4. Customer / ZIP & Internal Fleet Parsing + Location Group Ordering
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
  assertEqual(
    Core.extractFleetNameFromCustomerText("FLEET - SHOP FLOOR BIKES INTERNAL FLEET"),
    "Shop Floor Bikes",
    "Extracts title-cased Shop Floor Bikes from live Lightspeed uppercase header"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText("FLEET - EDUCATION INTERNAL FLEET"),
    "Education",
    "Extracts title-cased Education from live Lightspeed uppercase header"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText(
      "FLEET - CWA TRISHAWS INTERNAL FLEET",
      CONFIG.zipCapture.preservedAcronyms
    ),
    "CWA Trishaws",
    "Preserves CWA acronym from CONFIG.zipCapture.preservedAcronyms while title-casing Trishaws"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText("FLEET - CWA TRISHAWS INTERNAL FLEET"),
    "Cwa Trishaws",
    "Without preservedAcronyms parameter, title-cases cleanly without duplicating shop acronym list in core.js"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText("FLEET - ADAMS SCHOOL INTERNAL FLEET"),
    "Adams School",
    "Extracts specific school fleet name from Fleet - Adams School"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText(
      "FLEET - CHS ENGINEERING CLUB INTERNAL FLEET",
      CONFIG.zipCapture.preservedAcronyms
    ),
    "CHS Engineering Club",
    "Preserves CHS acronym from CONFIG.zipCapture.preservedAcronyms while title-casing Engineering Club"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText(
      "FLEET - SMBSD YOUTH BIKES INTERNAL FLEET",
      CONFIG.zipCapture.preservedAcronyms
    ),
    "SMBSD Youth Bikes",
    "Preserves SMBSD school-district acronym while title-casing Youth Bikes"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText(
      "Fleet - SYV High School Attached Remove",
      CONFIG.zipCapture.preservedAcronyms
    ),
    "SYV High School",
    "Strips trailing Attached/Remove tokens on Fleet customer header"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText("WALK-IN ZIP 93101 ANONYMOUS ZIP"),
    "",
    "Returns empty fleet name for Walk-In ZIP customer"
  );
  assertEqual(
    Core.extractFleetNameFromCustomerText("JANE DOE"),
    "",
    "Returns empty fleet name for regular named customer"
  );
  assertEqual(
    Core.formatSidebarCustomerButtonLabel(true, "", "", "Customer / ZIP"),
    "Customer / ZIP",
    "Unattached label is Customer / ZIP"
  );
  assertEqual(
    Core.formatSidebarCustomerButtonLabel(false, "93101", "", "Customer / ZIP"),
    "✓ ZIP 93101",
    "Attached Walk-In ZIP shows ✓ ZIP 93101"
  );
  assertEqual(
    Core.formatSidebarCustomerButtonLabel(false, "", "Education", "Customer / ZIP"),
    "✓ Fleet: Education",
    "Attached Internal Fleet shows ✓ Fleet: Education"
  );
  assertEqual(
    Core.formatSidebarCustomerButtonLabel(false, "", "", "Customer / ZIP"),
    "✓ Customer Set",
    "Attached named customer shows ✓ Customer Set"
  );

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

  // 6. Universal Customer & Fleet Payment-Gate Truth Table (15 states)
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasItems: true,
      isFleetCustomer: false,
      hasOrphanedFleetDiscount: true,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: false,
      bannerMode: "clearingFleetDiscount",
      lockReason: "clearing_fleet_discount"
    },
    "Removing Fleet customer from a Fleet-discounted cart locks payment while clearing 100% Fleet discount"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: false,
      hasOrphanedFleetDiscount: true,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "clearingFleetDiscount",
      lockReason: "clearing_fleet_discount"
    },
    "Swapping Fleet customer to Walk-In ZIP 93109 blocks Complete $0 Sale while clearing 100% Fleet discount"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasItems: false,
      isFleetCustomer: false,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: false,
      bannerMode: "hidden",
      lockReason: "missing_customer"
    },
    "Empty cart without customer locks payment"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasItems: true,
      isFleetCustomer: false,
      currentTotal: 35
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: false,
      bannerMode: "hidden",
      lockReason: "missing_customer"
    },
    "Paid cart without customer locks payment"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: false,
      currentTotal: 35
    }),
    {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "hidden",
      lockReason: "none"
    },
    "Paid cart with customer unlocks payment"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: false,
      isFleetCustomer: false,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "hidden",
      lockReason: "none"
    },
    "Attached customer with empty cart stays hidden until items are added"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: false,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: true,
      disableCustomerBtn: true,
      bannerMode: "customerReadyZero",
      lockReason: "none"
    },
    "100%-discounted $0 customer cart shows sidebar Complete $0 Sale button and dims Card"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: false,
      currentTotal: 25
    }),
    {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "hidden",
      lockReason: "none"
    },
    "Customer cart with positive balance hides $0 slot so paid checkout proceeds normally"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: false,
      isFleetCustomer: true,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "fleetAwaitingItems",
      lockReason: "fleet_awaiting_items"
    },
    "Internal Fleet customer with empty cart prompts for parts/labor and keeps payment locked"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: true,
      currentTotal: 15.98
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "fleetNeedsDiscount",
      lockReason: "fleet_needs_discount"
    },
    "Internal Fleet customer with unzeroed parts + repair labor prompts Apply 100% Fleet ($0)"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: true,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: true,
      disableCustomerBtn: true,
      bannerMode: "fleetReadyZero",
      lockReason: "none"
    },
    "Internal Fleet customer after 100% Shop / Fleet Use unlocks Complete $0 Sale and dims Card"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      isFleetCustomer: true,
      hasFleetIncompatibleItem: true,
      currentTotal: 5
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "fleetIncompatibleItemConflict",
      lockReason: "fleet_incompatible_mix"
    },
    "Internal Fleet customer mixed with DIY Stand Time or Donation blocks 100% Fleet write-off"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: false,
      hasItems: true,
      unpricedPromptItemName: "Refurbished Adult Bike",
      hasPendingCustomPrice: false,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: true,
      bannerMode: "unpricedPromptItem",
      lockReason: "unpriced_item"
    },
    "Unpriced prompt-price item locks payment and shows sidebar warning alert"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: false,
      customerMissing: true,
      hasItems: true,
      unpricedPromptItemName: "Refurbished Adult Bike",
      hasPendingCustomPrice: true,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: true,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: false,
      bannerMode: "hidden",
      lockReason: "unpriced_item"
    },
    "While pendingCustomPrice is actively saving, locks payment without flashing error alert"
  );
  assertEqual(
    Core.evaluatePaymentGate({
      isCollapsed: true,
      customerMissing: true,
      hasItems: true,
      isFleetCustomer: false,
      currentTotal: 0
    }),
    {
      lockPaymentButtons: false,
      lockCardOnZeroTotal: false,
      disableCustomerBtn: false,
      bannerMode: "hidden",
      lockReason: "none"
    },
    "Collapsed mode completely unlocks native Lightspeed controls"
  );

  const passMsg = `[PASS] unit_tests.js passed all ${assertions} assertions.`;
  if (typeof print === "function") {
    print(passMsg);
  } else if (typeof console !== "undefined" && typeof console.log === "function") {
    console.log(passMsg);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
