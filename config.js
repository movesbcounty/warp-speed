/**
 * Bici Centro — MOVE Warp-Speed Register Configuration (`config.js`)
 *
 * Single source of truth for:
 *   1. Extension version, UI branding, and operational timing/validation constants.
 *   2. Shop location rules, tax-offset discount IDs, and 100% internal fleet write-off discount ID.
 *   3. Universal Customer / ZIP quick-picker profiles (18 Walk-In ZIPs + 3 Internal Shop & Program Fleets).
 *   4. All 5 category tiles, duration selector bars, and 24 catalog items (System IDs, Item IDs, prices, presets).
 *   5. Lightspeed Retail (R-Series) BackOffice reference configuration for provisioning or auditing an account.
 *
 * To adapt this extension for another community bike shop on Lightspeed R-Series, update ONLY this file.
 * All runtime lookup maps and description matchers (`BiciWarpSpeed.DERIVED`) are built automatically at load time.
 */

(function (root) {
  "use strict";

  const namespace = (root.BiciWarpSpeed = root.BiciWarpSpeed || {});

  const CONFIG = {
    version: "1.3.12",

    branding: {
      badgeLabel: "MOVE Warp-Speed v1.3",
      safeModeBadgeLabel: "SAFE MODE",
      title: "Bici Centro Register",
      collapsedSubtitle: "Collapsed — Standard Lightspeed View Active (Click bar to expand)"
    },

    // Toolbar popup operating modes (`chrome.storage.local` -> `bici_operating_mode`)
    operatingModes: {
      defaultMode: "full",
      options: [
        {
          id: "full",
          title: "Full Mode",
          badge: "Default",
          description:
            "Standard 5-tile menu with quick price presets, Customer / ZIP, and 1-click $0 checkouts."
        },
        {
          id: "safe",
          title: "Safe Mode",
          badge: "Backup",
          description:
            "Basic 5-tile menu and Customer / ZIP only. Use if Full Mode isn't working properly."
        },
        {
          id: "off",
          title: "Off",
          badge: "Standard",
          description:
            "Turns off MOVE Warp-Speed and shows the standard Lightspeed register."
        }
      ]
    },

    // Operational limits, debounce timings, FLIP animation durations, and cross-page TTL safeguards
    limitsAndTiming: {
      defaultToastMs: 3500,
      crossPageActionTtlMs: 8000,
      customPriceExpiryMs: 8000,
      customPriceRetryDelaysMs: [50, 150, 300, 500, 800, 1200],
      discountInFlightResetMs: 2500,
      orphanDiscountResyncDelayMs: 120,
      postSaveSanitizeDelayMs: 200,
      maxCustomPriceDollars: 25000,
      zeroDollarEpsilon: 0.001,
      zipCodeLength: 5,
      flipOpenDurationMs: 140,
      flipCloseDurationMs: 135,
      flipSiblingFadeMs: 120,
      zipHeightAnimDurationMs: 160,
      zipCloseBeforeSubmitMs: 165,
      zipAttentionShakeMs: 450
    },

    // Centralized user-facing button, tooltip & alert copy
    messages: {
      customerButtonLabel: "Customer / ZIP",
      customerPickerTitle: "Select Walk-In ZIP or Internal Shop / Program Fleet",
      customerPickerHint:
        "For named customers or specific school fleets (e.g., Fleet - Adams School), use Search Customers below.",
      lockedPaymentPrompt: "Click 'Customer / ZIP' (or Search Customers) to enable payment.",
      selectCustomerUnsetTooltip: "Select Walk-In ZIP, Fleet, or Customer to enable payment.",
      customerAttachedTooltip: "Customer attached to sale.",
      applyFleetDiscountLabel: "Apply 100% Fleet ($0)",
      applyingFleetDiscountLabel: "Applying 100%…",
      applyFleetDiscountTooltip:
        "Applies 'Shop / Fleet Use - 100%' discount in background without leaving Register.",
      completeZeroSaleLabel: "✓ Complete $0 Sale →",
      clearingFleetStatusText: "🔄 Removing 100% Fleet discount…",
      fleetConflictAlertHtml:
        "⛔ <strong>Fleet Conflict:</strong> Remove <strong>Stand Time or Donations</strong> from this Fleet ticket.",
      fleetAwaitingItemsPrompt: "Add parts (and optional repair labor) to this Internal Fleet ticket first.",
      fleetNeedsDiscountPrompt: "Click 'Apply 100% Fleet ($0)' above Card first.",
      clearingFleetDiscountPrompt: "Removing 100% Fleet discount since Fleet customer was removed…",
      zeroTotalCardPrompt: "Total is $0.00 — click '✓ Complete $0 Sale →' above Card.",
      fleetIncompatibleMixPrompt:
        "Remove DIY Stand Time or Donations from this Internal Fleet ticket to continue.",
      alreadyAttachedCustomerError:
        "A customer is already attached to this sale (click 'Remove' next to the customer name first if you want to change it).",
      missingItemInputError: "Could not locate Lightspeed Item input box on this screen.",
      cartRowToggleTooltip: "Click to expand or collapse item details",
      backToRegisterTooltip: "Back to Register",
      backToTileHomeTooltip: "Back to Tile Home",
      expandHeaderBarTooltip: "Click anywhere on this bar to expand the MOVE Warp-Speed Panel",
      expandButtonTooltip: "Expand MOVE Warp-Speed Panel",
      collapseButtonTooltip: "Collapse MOVE Warp-Speed Panel (Show Standard Lightspeed View)",
      finishZeroFleetTooltip: "Finish $0.00 Internal Fleet ticket without using the Card reader.",
      finishZeroCustomerTooltip: "Finish $0.00 sale without using the Card reader.",
      safeModePillTooltip: "Safe Mode active — basic 5-tile menu only",
      safeModeCustomerTooltip: "Attach Walk-In Customer ZIP or Internal Fleet"
    },

    // Short-lived sessionStorage keys & persistent chrome.storage.local operating mode key
    storageKeys: {
      operatingMode: "bici_operating_mode",
      autoApplyFleetDiscount: "bici_auto_apply_fleet_discount",
      autoClearFleetDiscount: "bici_auto_clear_fleet_discount",
      fleetDiscountActiveOnCart: "bici_fleet_discount_active",
      attachedFleetCustomer: "bici_attached_fleet_customer",
      autoFinishZeroSale: "bici_auto_finish_zero_sale",
      panelCollapsed: "bici_panel_collapsed"
    },

    // Location-specific register rules & Lightspeed Discount IDs
    locationRules: {
      northCountyShopKeyword: "santa maria",
      clearAllDiscountsId: "0", // "None / Clear All"
      fleetWriteoffDiscountId: "19", // "Shop / Fleet Use - 100%"
      fleetWriteoffMatchText: "shop / fleet use",
      southCountyTaxDiscount: {
        id: "13",
        matchText: "exact amount - tax discount (sb)"
      },
      northCountyTaxDiscount: {
        id: "20",
        matchText: "exact amount - tax discount (sm)"
      }
    },

    // Native Lightspeed custom menu buttons hidden while Warp-Speed is expanded (restored when collapsed)
    legacyButtons: {
      elementIds: ["miscButton", "laborButton"],
      customButtonLabels: ["stand time"],
      sharedCustomerProtectedButtonIds: ["customerEditButton", "customerNoteButton", "customerShipButton"]
    },

    // Universal Customer / ZIP & Internal Fleet Quick Picker
    // Attaches directly via `register.php?form_name=select_customer&customer_id=<id>` on live `register.php`
    // (immune to Lightspeed's `Delete All` -> `ajax_forms.php` form-action bug).
    zipCapture: {
      customerSearchPrefix: "ZIP ",
      preservedAcronyms: [
        "CWA",
        "SYV",
        "SBCC",
        "USD",
        "SBUSD",
        "GUSD",
        "CUSD",
        "SMBSD",
        "LUSD",
        "UCSB",
        "YMCA",
        "CHS"
      ],
      southCounty: {
        title: "South County",
        items: [
          { zip: "93013", customerId: "8836" },
          { zip: "93101", customerId: "8828" },
          { zip: "93103", customerId: "8829" },
          { zip: "93105", customerId: "8830" },
          { zip: "93108", customerId: "8831" },
          { zip: "93109", customerId: "8832" },
          { zip: "93110", customerId: "8833" },
          { zip: "93111", customerId: "8834" },
          { zip: "93117", customerId: "8835" }
        ]
      },
      northCounty: {
        title: "North County & Santa Ynez Valley",
        items: [
          { zip: "93427", customerId: "8842" },
          { zip: "93434", customerId: "8840" },
          { zip: "93436", customerId: "8841" },
          { zip: "93454", customerId: "8837" },
          { zip: "93455", customerId: "8838" },
          { zip: "93458", customerId: "8839" },
          { zip: "93460", customerId: "8844" },
          { zip: "93463", customerId: "8843" }
        ]
      },
      outOfArea: {
        title: "Outside Santa Barbara County",
        tooltip: "Out of Area / Visitor (Walk-In ZIP 00000)",
        zip: "00000",
        customerId: "8845"
      },
      fleetCustomers: {
        title: "Internal Shop & Program Bikes",
        items: [
          {
            key: "shopFloor",
            label: "Shop Floor Bike",
            searchQuery: "Fleet - Shop Floor Bikes",
            customerId: "8856",
            tooltip: "Bici Centro Sales-Floor Bike Refurbishment (attaches Fleet - Shop Floor Bikes)"
          },
          {
            key: "education",
            label: "Education Fleet",
            searchQuery: "Fleet - Education",
            customerId: "8850",
            tooltip: "Internal Youth Education Fleet (attaches Fleet - Education)"
          },
          {
            key: "cwa",
            label: "CWA Trishaws",
            searchQuery: "Fleet - CWA Trishaws",
            customerId: "8851",
            tooltip: "Internal Cycling Without Age Trishaw Fleet (attaches Fleet - CWA Trishaws)"
          }
        ]
      }
    },

    // Segmented duration selector bars for timed service & stand-time blocks
    durationBars: {
      labor: {
        defaultMultiplier: 1, // 10 Min ($10.00 Acoustic / $15.00 E-Bike)
        options: [
          [1, "10 Min"],
          [2, "20 Min"],
          [3, "30 Min"],
          [4, "40 Min"],
          [5, "50 Min"],
          [6, "1 Hour"],
          [9, "1.5 Hours"]
        ]
      },
      diy: {
        defaultMultiplier: 2, // 1 Hour ($10.00 = 2 x 30m blocks)
        options: [
          [1, "30 Min"],
          [2, "1 Hour"],
          [3, "1.5 Hours"],
          [4, "2 Hours"],
          [6, "3 Hours"]
        ]
      }
    },

    // Ordered 5-Tile Register Catalog (17 Custom Non-Inventory SKUs + 7 Retail Staples = 24 Items).
    // `title` is shared by both the top-level Home Tile and the open Submenu Header.
    menuOrder: ["labor", "diy", "bikes", "usedParts", "newParts"],

    menus: {
      labor: {
        title: "Service & Repair Labor",
        theme: "bici-theme-cyan",
        hideCartTaxFields: true,
        disallowInFleetCheckout: false,
        items: [
          {
            name: "Acoustic Bike Labor — 10 Min ($60/hr)",
            lsDescription: "Labor - Acoustic Bike (10 Min)",
            sku: "SVC-ACOUSTIC-10M",
            systemId: "210000008163",
            itemId: "7856",
            unitPrice: 10.0,
            taxable: false,
            taxClassId: "4",
            category: "None",
            timed: {
              unitMinutes: 10,
              unitLabel: "10m",
              baseName: "Acoustic Bike Labor",
              rateSuffix: "($60/hr)"
            }
          },
          {
            name: "E-Bike / Cargo Bike Labor — 10 Min ($90/hr)",
            lsDescription: "Labor - E-Bike / Cargo Bike (10 Min)",
            sku: "SVC-EBIKE-10M",
            systemId: "210000008166",
            itemId: "7859",
            unitPrice: 15.0,
            taxable: false,
            taxClassId: "4",
            category: "None",
            timed: {
              unitMinutes: 10,
              unitLabel: "10m",
              baseName: "E-Bike / Cargo Bike Labor",
              rateSuffix: "($90/hr)"
            }
          },
          {
            name: "Custom Repair Labor",
            lsDescription: "Labor - Custom Repair Amount",
            lsAliases: ["repair"],
            sku: "SVC-CUSTOM-LABOR",
            systemId: "210000008199",
            itemId: "7892",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [5, 10, 15, 20, 25, 35, 50, 75],
            taxable: false,
            taxClassId: "4",
            category: "None"
          }
        ]
      },

      diy: {
        title: "DIY Stand Time & Donations",
        theme: "bici-theme-green",
        hideCartTaxFields: true,
        disallowInFleetCheckout: true,
        items: [
          {
            name: "DIY Stand Time — 30 Min ($10/hr)",
            lsDescription: "DIY Stand Time - 30 Min",
            lsAliases: ["stand time (labor)"],
            sku: "DIY-STAND-30M",
            systemId: "210000008168",
            itemId: "7861",
            unitPrice: 5.0,
            taxable: false,
            taxClassId: "4",
            category: "Stand Time",
            timed: {
              unitMinutes: 30,
              unitLabel: "30m",
              baseName: "DIY Stand Time",
              rateSuffix: "($10/hr)"
            }
          },
          {
            name: "Cash / Register Donation — $5 Block",
            lsDescription: "Cash / Register Donation",
            sku: "DONATION-5",
            systemId: "210000008197",
            itemId: "7890",
            unitPrice: 5.0,
            taxable: false,
            taxClassId: "1",
            category: "Donations"
          },
          {
            name: "Cash / Register Donation",
            lsDescription: "Cash / Register Donation (Custom Amount)",
            lsAliases: ["donation"],
            sku: "DONATION-CUSTOM",
            systemId: "210000008196",
            itemId: "7889",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [1, 2, 5, 10, 15, 20, 25, 50],
            taxable: false,
            taxClassId: "1",
            category: "Donations"
          }
        ]
      },

      bikes: {
        title: "Used Bikes",
        theme: "bici-theme-orange",
        hideCartTaxFields: true,
        disallowInFleetCheckout: false,
        items: [
          {
            name: "Refurbished Adult Bike",
            lsDescription: "Used Bike - Refurbished Adult",
            sku: "BIKE-USED-ADULT",
            systemId: "210000008169",
            itemId: "7862",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [100, 125, 150, 175, 200, 225, 250, 275, 300, 350],
            taxable: true,
            taxClassId: "1",
            category: "Used Bikes"
          },
          {
            name: "Refurbished Youth Bike",
            lsDescription: "Used Bike - Refurbished Youth",
            sku: "BIKE-USED-YOUTH",
            systemId: "210000008170",
            itemId: "7863",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [35, 40, 50, 60, 75, 100, 125, 150],
            taxable: true,
            taxClassId: "1",
            category: "Used Bikes"
          },
          {
            name: "As-Is Project Bike",
            lsDescription: "Used Bike - As-Is Project",
            sku: "BIKE-AS-IS",
            systemId: "210000008171",
            itemId: "7864",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [25, 40, 50, 75, 100, 125, 150, 200],
            taxable: true,
            taxClassId: "1",
            category: "Used Bikes"
          },
          {
            name: "Community Referral Bike",
            lsDescription: "Used Bike - Community Referral",
            sku: "BIKE-COMMUNITY-REFERRAL",
            systemId: "210000008225",
            itemId: "7918",
            unitPrice: 0.0,
            promptPrice: true,
            fixedSalePrice: 50.0,
            presets: [75, 100, 125, 150, 175, 200, 225, 250, 300, 350],
            taxable: true,
            taxClassId: "1",
            category: "Used Bikes"
          }
        ]
      },

      usedParts: {
        title: "Used Parts",
        theme: "bici-theme-purple",
        hideCartTaxFields: true,
        disallowInFleetCheckout: false,
        items: [
          {
            name: "Wheels, Tires & Tubes",
            lsDescription: "Used Part - Wheels, Tires & Tubes",
            sku: "USED-WHEELS-TIRES",
            systemId: "210000008172",
            itemId: "7865",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [5, 10, 15, 20, 25, 30, 40, 50],
            taxable: true,
            taxClassId: "1",
            category: "Used Parts and Accessories"
          },
          {
            name: "Drivetrain & Brakes",
            lsDescription: "Used Part - Drivetrain & Brakes",
            sku: "USED-DRIVETRAIN-BRAKES",
            systemId: "210000008173",
            itemId: "7866",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [5, 8, 10, 12, 15, 20, 25, 30],
            taxable: true,
            taxClassId: "1",
            category: "Used Parts and Accessories"
          },
          {
            name: "Cockpit & Seating",
            lsDescription: "Used Part - Cockpit & Seating",
            sku: "USED-COCKPIT-SEATING",
            systemId: "210000008174",
            itemId: "7867",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [5, 10, 15, 20, 25, 30, 40],
            taxable: true,
            taxClassId: "1",
            category: "Used Parts and Accessories"
          },
          {
            name: "Frames & Forks",
            lsDescription: "Used Part - Frames & Forks",
            sku: "USED-FRAMES-FORKS",
            systemId: "210000008175",
            itemId: "7868",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [10, 15, 20, 35, 40, 50, 75, 100],
            taxable: true,
            taxClassId: "1",
            category: "Used Parts and Accessories"
          },
          {
            name: "Small / Bin Hardware",
            lsDescription: "Used Part - Small / Bin Hardware",
            sku: "USED-SMALL-BIN",
            systemId: "210000008176",
            itemId: "7869",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [1, 2, 3, 5, 8, 10, 15, 20],
            taxable: true,
            taxClassId: "1",
            category: "Used Parts and Accessories"
          },
          {
            name: "Accessories & Misc",
            lsDescription: "Used Part - Accessories & Misc",
            sku: "USED-ACCESSORIES-MISC",
            systemId: "210000008229",
            itemId: "7922",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [],
            notePrompt: {
              required: false,
              maxLength: 140,
              placeholder: "Description / note (optional, e.g., panniers, rear rack)"
            },
            taxable: true,
            taxClassId: "1",
            category: "Used Parts and Accessories"
          }
        ]
      },

      newParts: {
        title: "New Parts",
        theme: "bici-theme-blue",
        hideCartTaxFields: true,
        disallowInFleetCheckout: false,
        items: [
          {
            name: "Tube 26x1.95-2.125 Schrader",
            lsDescription: "Tube Sunlt 26x1.95-2.125",
            sku: "Tube 26 SV",
            systemId: "210000000183",
            itemId: null,
            unitPrice: 5.98,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Tube 700x35-40 Schrader",
            lsDescription: "Tubes Sunlt Utilit 700x35-40",
            sku: "Tube 700 SV",
            systemId: "210000005101",
            itemId: null,
            unitPrice: 5.98,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Park VP-1 Vulcanized Patch Kit",
            lsDescription: "Tire Part Park Vp-1",
            sku: "VP-1",
            systemId: "210000000799",
            itemId: null,
            unitPrice: 4.0,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Sunlite Standard U-Lock 4x7.75",
            lsDescription: "Lock Sunlt U Std",
            sku: "U-Lock",
            systemId: "210000000108",
            itemId: null,
            unitPrice: 25.0,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Lights Front/Rear Pair",
            lsDescription: "Lights Front/Rear Pair",
            sku: "Retail Lights",
            systemId: "210000000736",
            itemId: null,
            unitPrice: 10.0,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Shift Cable (Standard)",
            lsDescription: "Shift Cable",
            sku: "Shift Cable",
            systemId: "210000000013",
            itemId: null,
            unitPrice: 3.75,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Brake Housing (per ft)",
            lsDescription: "Brake Housing /Ft",
            sku: "Brake Housing",
            systemId: "210000000745",
            itemId: null,
            unitPrice: 4.0,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          },
          {
            name: "Unlisted / No-Barcode Item",
            lsDescription: "New Part - Unlisted / Barcode Issue",
            sku: "NEW-PART-UNLISTED",
            systemId: "210000008230",
            itemId: "7923",
            unitPrice: 0.0,
            promptPrice: true,
            presets: [],
            isFallbackItem: true,
            notePrompt: {
              required: true,
              minLength: 3,
              maxLength: 140,
              placeholder: "Item description (required, e.g., Bell youth helmet)"
            },
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          }
        ]
      }
    },

    // Legacy Lightspeed timed items not shown in Warp-Speed tiles that should still get live duration badges if rung manually
    legacyTimedItemSpecs: [
      { match: "stand time (labor)", mins: 60, unitLabel: "1 hr" }
    ],

    // Complete Lightspeed Retail (R-Series) BackOffice provisioning manifest (MOVE SBC Reference Account: 187892)
    backOfficeReference: {
      accountId: "187892",
      organizationName: "MOVE Santa Barbara County",
      generalOptions: {
        path: "Settings -> General Options -> Register Settings",
        separateSaleLines: {
          domId: "#view_separate_sale_lines",
          value: true,
          reason: "Ensures multiple custom-priced items of the same SKU create separate Qty 1 cart lines instead of merging."
        },
        separateSaleLinesQuantityAdjustments: {
          domId: "#view_separate_sale_lines_quantity_adjustments",
          value: false,
          reason: "Keeps multi-block timed items (e.g., 3 x 10m labor) consolidated on a single row."
        }
      },
      shops: [
        { shopId: "1", name: "Bici Centro Santa Barbara", salesTaxId: "1", taxDiscountId: "13" },
        { shopId: "2", name: "Bici Centro Santa Maria", salesTaxId: "2", taxDiscountId: "20" },
        { shopId: "3", name: "Bici Centro SBCC", salesTaxId: "1", taxDiscountId: "13" }
      ],
      salesTaxes: [
        { salesTaxId: "1", name: "Sales Tax Santa Barbara", ratePercent: 9.25 },
        { salesTaxId: "2", name: "Sales Tax Santa Maria", ratePercent: 8.75 },
        { salesTaxId: "6", name: "Exempt", ratePercent: 0.0 }
      ],
      taxClasses: [
        { taxClassId: "1", name: "Item", notes: "Taxable retail parts, used bikes, and used parts (with per-item tax unchecked on donations)." },
        { taxClassId: "4", name: "Labor", notes: "0% non-taxable bicycle repair labor and DIY stand time per CA CDTFA Reg. 1546." }
      ],
      // Ordered in exact register dropdown display priority (None/Clear All is always pinned at rank 0,
      // and Shop / Fleet Use - 100% is pinned at the bottom when an Internal Fleet customer is attached).
      discounts: [
        { discountId: "23", name: "Community Access - 25%", percent: 25.0, requireCustomer: false, scope: "all" },
        { discountId: "16", name: "Community Access - 50%", percent: 50.0, requireCustomer: false, scope: "all" },
        { discountId: "22", name: "Community Access - 75%", percent: 75.0, requireCustomer: false, scope: "all" },
        { discountId: "15", name: "Community Access - 100%", percent: 100.0, requireCustomer: false, scope: "all" },
        { discountId: "4", name: "Staff / Volunteer - 50%", percent: 50.0, requireCustomer: false, scope: "all" },
        { discountId: "10", name: "10% off Promotion", percent: 10.0, requireCustomer: false, scope: "all" },
        { discountId: "13", name: "Exact Amount - Tax Discount (SB)", percent: 8.47, requireCustomer: false, scope: ["1", "3"] },
        { discountId: "20", name: "Exact Amount - Tax Discount (SM)", percent: 8.04, requireCustomer: false, scope: ["2"] },
        { discountId: "19", name: "Shop / Fleet Use - 100%", percent: 100.0, requireCustomer: false, scope: "all" }
      ],
      walkInCustomerType: {
        name: "Anonymous ZIP",
        customerTypeId: "12",
        namingPattern: "Walk-In, ZIP <zip>"
      },
      internalFleetCustomerType: {
        name: "Internal Fleet",
        customerTypeId: "13",
        namingPattern: "Fleet - <Fleet or School Name>"
      },
      // Option 2 Native Fallback (`Settings -> Custom Menus -> Register: Sale Tab`, Menu ID: 1)
      // STAGED SPECIFICATION ONLY — NOT YET INSTALLED IN LIVE BACKOFFICE (account-wide setting across SB, SM, SBCC).
      customMenus: {
        status: "staged_not_installed",
        targetMenuName: "Register: Sale Tab",
        targetMenuId: "1",
        scopeWarning: "Account-wide setting in Lightspeed R-Series: saving changes immediately updates Register toolbars at Santa Barbara, Santa Maria, and SBCC.",
        replacesLegacyButton: { title: "Stand Time", sortOrder: 4, legacySystemId: "210000000735" },
        submenus: [
          {
            menuKey: "labor",
            toolbarTitle: "1. Labor",
            submenuName: "WS 1 - Service & Repair Labor",
            sortOrder: 4,
            buttonSystemIds: ["210000008163", "210000008166", "210000008199"]
          },
          {
            menuKey: "diy",
            toolbarTitle: "2. DIY & Donations",
            submenuName: "WS 2 - DIY Stand Time & Donations",
            sortOrder: 5,
            buttonSystemIds: ["210000008168", "210000008197", "210000008196"]
          },
          {
            menuKey: "bikes",
            toolbarTitle: "3. Used Bikes",
            submenuName: "WS 3 - Used Bikes",
            sortOrder: 6,
            buttonSystemIds: ["210000008169", "210000008170", "210000008171", "210000008225"]
          },
          {
            menuKey: "usedParts",
            toolbarTitle: "4. Used Parts",
            submenuName: "WS 4 - Used Parts",
            sortOrder: 7,
            buttonSystemIds: [
              "210000008172",
              "210000008173",
              "210000008174",
              "210000008175",
              "210000008176",
              "210000008229"
            ]
          },
          {
            menuKey: "newParts",
            toolbarTitle: "5. New Parts",
            submenuName: "WS 5 - Quick New Parts",
            sortOrder: 8,
            buttonSystemIds: [
              "210000000183",
              "210000005101",
              "210000000799",
              "210000000108",
              "210000000736",
              "210000000013",
              "210000000745",
              "210000008230"
            ]
          }
        ]
      }
    }
  };

  /**
   * Build derived runtime lookup structures once so no ID or description string is ever duplicated.
   */
  function buildDerivedLookups(cfg) {
    const systemIdToItemId = {};
    const itemBySystemId = {};
    const fleetConflictDescriptions = [];
    const newPartsDescriptions = [];
    const hideTaxDescriptions = [];
    const promptPriceSpecs = [];
    const timedSpecsByDesc = [];
    const allowedWalkInZips = [];
    const zipToCustomerId = {};
    const fleetByKey = {};
    const legacyCustomButtonLabels = [];
    const discountRankById = {};
    const discountRankByName = {};
    const discountKnownLabels = ["none / clear all"];

    const pushUniqueLower = (arr, str) => {
      if (!str) return;
      const lower = String(str).trim().toLowerCase();
      if (lower && !arr.includes(lower)) {
        arr.push(lower);
      }
    };

    if (cfg.locationRules && cfg.locationRules.clearAllDiscountsId !== undefined) {
      discountRankById[String(cfg.locationRules.clearAllDiscountsId)] = 0;
    }
    if (cfg.backOfficeReference && Array.isArray(cfg.backOfficeReference.discounts)) {
      cfg.backOfficeReference.discounts.forEach((d, idx) => {
        if (!d) return;
        const isFleet =
          cfg.locationRules && String(d.discountId) === String(cfg.locationRules.fleetWriteoffDiscountId);
        const rank = isFleet ? 900 : idx + 1;
        if (d.discountId !== undefined && d.discountId !== null) {
          discountRankById[String(d.discountId)] = rank;
        }
        if (d.name) {
          const lower = String(d.name).trim().toLowerCase();
          discountRankByName[lower] = rank;
          pushUniqueLower(discountKnownLabels, lower);
        }
      });
    }

    if (cfg.legacyButtons && Array.isArray(cfg.legacyButtons.customButtonLabels)) {
      cfg.legacyButtons.customButtonLabels.forEach((lbl) => pushUniqueLower(legacyCustomButtonLabels, lbl));
    }
    if (
      cfg.backOfficeReference &&
      cfg.backOfficeReference.customMenus &&
      Array.isArray(cfg.backOfficeReference.customMenus.submenus)
    ) {
      cfg.backOfficeReference.customMenus.submenus.forEach((sub) =>
        pushUniqueLower(legacyCustomButtonLabels, sub.toolbarTitle)
      );
    }

    if (cfg.zipCapture) {
      const zipEntries = []
        .concat((cfg.zipCapture.southCounty && cfg.zipCapture.southCounty.items) || [])
        .concat((cfg.zipCapture.northCounty && cfg.zipCapture.northCounty.items) || [])
        .concat(cfg.zipCapture.outOfArea ? [cfg.zipCapture.outOfArea] : []);
      zipEntries.forEach((entry) => {
        if (entry && entry.zip) {
          const z = String(entry.zip);
          if (!allowedWalkInZips.includes(z)) {
            allowedWalkInZips.push(z);
          }
          if (entry.customerId && /^\d+$/.test(String(entry.customerId))) {
            zipToCustomerId[z] = String(entry.customerId);
          }
        }
      });

      const fleetItems = (cfg.zipCapture.fleetCustomers && cfg.zipCapture.fleetCustomers.items) || [];
      fleetItems.forEach((fl) => {
        if (fl && fl.key) {
          fleetByKey[fl.key] = {
            key: String(fl.key),
            label: String(fl.label || fl.key),
            searchQuery: String(fl.searchQuery || ""),
            customerId: fl.customerId && /^\d+$/.test(String(fl.customerId)) ? String(fl.customerId) : null
          };
        }
      });
    }

    cfg.menuOrder.forEach((menuKey) => {
      const menu = cfg.menus[menuKey];
      if (!menu || !Array.isArray(menu.items)) return;

      menu.items.forEach((item) => {
        itemBySystemId[item.systemId] = item;
        if (item.itemId) {
          systemIdToItemId[item.systemId] = String(item.itemId);
        }

        const matchStrings = [item.lsDescription, item.name].concat(item.lsAliases || []);

        if (menuKey === "newParts") {
          matchStrings.forEach((s) => pushUniqueLower(newPartsDescriptions, s));
        }

        if (menu.disallowInFleetCheckout) {
          [item.lsDescription, item.name].forEach((s) => pushUniqueLower(fleetConflictDescriptions, s));
        }

        if (menu.hideCartTaxFields) {
          matchStrings.forEach((s) => pushUniqueLower(hideTaxDescriptions, s));
        }

        if (item.promptPrice) {
          promptPriceSpecs.push({
            systemId: item.systemId,
            lsDescLower: String(item.lsDescription).trim().toLowerCase(),
            displayName: item.name
          });
        }

        if (item.timed && item.timed.unitMinutes) {
          timedSpecsByDesc.push({
            match: String(item.lsDescription).trim().toLowerCase(),
            mins: item.timed.unitMinutes,
            unitLabel: item.timed.unitLabel
          });
        }
      });
    });

    (cfg.legacyTimedItemSpecs || []).forEach((spec) => {
      pushUniqueLower(fleetConflictDescriptions, spec.match);
      timedSpecsByDesc.push({
        match: String(spec.match).trim().toLowerCase(),
        mins: spec.mins,
        unitLabel: spec.unitLabel
      });
    });

    return {
      systemIdToItemId,
      itemBySystemId,
      allowedWalkInZips,
      zipToCustomerId,
      fleetByKey,
      sharedCustomerIds: Array.from(
        new Set(
          Object.values(zipToCustomerId).concat(
            Object.values(fleetByKey)
              .map((fl) => fl.customerId)
              .filter(Boolean)
          )
        )
      ),
      legacyCustomButtonLabels,
      discountRankById,
      discountRankByName,
      discountKnownLabels,
      fleetConflictDescriptions,
      newPartsDescriptions,
      hideTaxDescriptions,
      promptPriceSpecs,
      timedSpecsByDesc
    };
  }

  namespace.CONFIG = CONFIG;
  namespace.DERIVED = buildDerivedLookups(CONFIG);
})(typeof globalThis !== "undefined" ? globalThis : this);
