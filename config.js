/**
 * Bici Centro — MOVE Warp-Speed Register Configuration (`config.js`)
 *
 * Single source of truth for:
 *   1. Extension version, UI branding, and operational timing/validation constants.
 *   2. Shop location rules, tax-offset discount IDs, and 100% internal fleet write-off discount ID.
 *   3. Walk-In anonymous customer ZIP groups (South County, North County & SYV, Out of Area).
 *   4. All 7 category tiles, duration selector bars, and 30 catalog items (System IDs, Item IDs, prices, presets).
 *   5. Lightspeed Retail (R-Series) BackOffice reference configuration for provisioning or auditing an account.
 *
 * To adapt this extension for another community bike shop on Lightspeed R-Series, update ONLY this file.
 * All runtime lookup maps and description matchers (`BiciWarpSpeed.DERIVED`) are built automatically at load time.
 */

(function (root) {
  "use strict";

  const namespace = (root.BiciWarpSpeed = root.BiciWarpSpeed || {});

  const CONFIG = {
    version: "1.2.0",

    branding: {
      badgeLabel: "MOVE Warp-Speed v1.2",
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
            "Standard 7-tile menu with quick price presets, Select ZIP, and 1-click $0 checkouts."
        },
        {
          id: "safe",
          title: "Safe Mode",
          badge: "Backup",
          description:
            "Basic 7-tile menu and Select ZIP only. Use if Full Mode isn't working properly."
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

    // Centralized user-facing tooltip & alert copy
    messages: {
      lockedPaymentPrompt: "Click 'Select ZIP' to enable payment.",
      lockedDistributionPrompt: "Click 'Select ZIP' to complete distribution.",
      selectZipUnsetTooltip: "Select customer ZIP code to enable payment.",
      customerAttachedTooltip: "Customer attached to sale.",
      fleetNoZipTooltip: "Internal Fleet Parts checkouts do not use a customer or ZIP.",
      fleetNeedsDiscountPrompt: "Click 'Apply 100% Shop / Fleet Use ($0)' on the banner above first.",
      fleetHasCustomerPrompt: "Remove the attached customer (or delete the Fleet Parts line) to continue.",
      fleetIncompatibleMixPrompt:
        "Separate customer items (Labor, Stand Time, Donations, or Safety Gear) from Fleet Parts.",
      alreadyAttachedCustomerError:
        "A customer is already attached to this sale (click 'Remove' next to the customer name first if you want to change it).",
      missingItemInputError: "Could not locate Lightspeed Item input box on this screen."
    },

    // Short-lived sessionStorage keys & persistent chrome.storage.local operating mode key
    storageKeys: {
      operatingMode: "bici_operating_mode",
      autoApplyFleetDiscount: "bici_auto_apply_fleet_discount",
      autoFinishZeroSale: "bici_auto_finish_zero_sale",
      panelCollapsed: "bici_panel_collapsed"
    },

    // Location-specific register rules & Lightspeed Discount IDs
    locationRules: {
      northCountyShopKeyword: "santa maria",
      fleetWriteoffDiscountId: "19", // "Shop / Fleet Use - 100%"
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
      customButtonLabels: ["stand time"]
    },

    // Anonymous Walk-In Customer ZIP selector groups (`Customers -> Walk-In, ZIP <zip>`)
    // When `customerId` is set, `Select ZIP` attaches directly via `register.php?form_name=select_customer&customer_id=<id>`,
    // bypassing Lightspeed's `#register_customer_search` POST form (which Lightspeed's own `Delete All` XHR corrupts to `ajax_forms.php`).
    zipCapture: {
      customerSearchPrefix: "ZIP ",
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

    // Ordered 7-Tile Register Catalog.
    // `title` is shared by both the top-level Home Tile and the open Submenu Header.
    menuOrder: ["labor", "diy", "bikes", "usedParts", "newParts", "safety", "bench"],

    menus: {
      labor: {
        title: "Service & Repair Labor",
        theme: "bici-theme-cyan",
        role: "standard",
        hideCartTaxFields: true,
        disallowInFleetCheckout: true,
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
            name: "Flat Fix Labor",
            lsDescription: "Labor - Flat Fix",
            sku: "SVC-FLAT-FIX",
            systemId: "210000008164",
            itemId: "7857",
            unitPrice: 15.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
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
        role: "standard",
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
        role: "standard",
        hideCartTaxFields: true,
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
          }
        ]
      },

      usedParts: {
        title: "Used Parts",
        theme: "bici-theme-purple",
        role: "standard",
        hideCartTaxFields: true,
        items: [
          {
            name: "Used Wheels, Tires & Tubes",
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
            name: "Used Drivetrain & Brakes",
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
            name: "Used Cockpit & Seating",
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
            name: "Used Frames & Forks",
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
          }
        ]
      },

      newParts: {
        title: "New Parts",
        theme: "bici-theme-blue",
        role: "standard",
        hideCartTaxFields: true,
        items: [
          {
            name: "New Tube 26x1.95-2.125 Schrader",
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
            name: "New Tube 700x35-40 Schrader",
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
            unitPrice: 3.0,
            taxable: true,
            taxClassId: "1",
            category: "New Parts & Accessories"
          }
        ]
      },

      safety: {
        title: "Free Safety Gear",
        theme: "bici-theme-rose",
        role: "safetyDistribution",
        hideCartTaxFields: true,
        hideCartPriceFields: true,
        disallowInFleetCheckout: true,
        items: [
          {
            name: "Free Light Set",
            lsDescription: "Safety Light Set - Community Distribution",
            sku: "DIST-SAFETY-LIGHTS",
            systemId: "210000008177",
            itemId: "7870",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "1",
            category: "Donations"
          },
          {
            name: "Free Helmet",
            lsDescription: "Safety Helmet - Community Distribution",
            sku: "DIST-SAFETY-HELMET",
            systemId: "210000008178",
            itemId: "7871",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "1",
            category: "Donations"
          }
        ]
      },

      bench: {
        title: "Fleet Parts",
        theme: "bici-theme-stone",
        role: "fleetCheckout",
        hideCartTaxFields: true,
        hideCartPriceFields: true,
        hideCartQtyField: true,
        items: [
          {
            name: "Shop Floor Bike Refurbishment",
            lsDescription: "Bench Work - Floor Bike Refurbishment",
            sku: "BENCH-FLOOR-REFURB",
            systemId: "210000008179",
            itemId: "7872",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
          },
          {
            name: "Education Fleet — South County",
            lsDescription: "Fleet Maint - Education South County",
            sku: "FLEET-EDU-SOUTH",
            systemId: "210000008180",
            itemId: "7873",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
          },
          {
            name: "Education Fleet — North County",
            lsDescription: "Fleet Maint - Education North County",
            sku: "FLEET-EDU-NORTH",
            systemId: "210000008181",
            itemId: "7874",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
          },
          {
            name: "Education Fleet — Santa Ynez Valley",
            lsDescription: "Fleet Maint - Education SYV",
            sku: "FLEET-EDU-SYV",
            systemId: "210000008182",
            itemId: "7875",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
          },
          {
            name: "Cycling Without Age — Trishaw Fleet",
            lsDescription: "Fleet Maint - CWA Trishaw Fleet",
            sku: "FLEET-CWA-TRISHAW",
            systemId: "210000008183",
            itemId: "7876",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
          },
          {
            name: "Bike Valet & Events Fleet",
            lsDescription: "Fleet Maint - Bike Valet & Events",
            sku: "FLEET-VALET-EVENTS",
            systemId: "210000008200",
            itemId: "7893",
            unitPrice: 0.0,
            taxable: false,
            taxClassId: "4",
            category: "None"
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
        { taxClassId: "1", name: "Item", notes: "Taxable retail parts, used bikes, and used parts (with per-item tax unchecked on $0 safety gear and donations)." },
        { taxClassId: "4", name: "Labor", notes: "0% non-taxable bicycle repair labor, DIY stand time, and internal fleet checkouts per CA CDTFA Reg. 1546." }
      ],
      discounts: [
        { discountId: "19", name: "Shop / Fleet Use - 100%", percent: 100.0, requireCustomer: false, scope: "all" },
        { discountId: "13", name: "Exact Amount - Tax Discount (SB)", percent: 8.47, requireCustomer: false, scope: ["1", "3"] },
        { discountId: "20", name: "Exact Amount - Tax Discount (SM)", percent: 8.04, requireCustomer: false, scope: ["2"] },
        { discountId: "15", name: "Community Access - 100%", percent: 100.0, requireCustomer: false, scope: "all" },
        { discountId: "16", name: "Community Access - 50%", percent: 50.0, requireCustomer: false, scope: "all" },
        { discountId: "17", name: "Partner / Program Referral - 100%", percent: 100.0, requireCustomer: false, scope: "all" },
        { discountId: "4", name: "Staff / Volunteer - 25%", percent: 25.0, requireCustomer: false, scope: "all" },
        { discountId: "10", name: "10% off Promotion", percent: 10.0, requireCustomer: false, scope: "all" }
      ],
      walkInCustomerType: {
        name: "Anonymous ZIP",
        customerTypeId: "12",
        namingPattern: "Walk-In, ZIP <zip>"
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
            buttonSystemIds: ["210000008163", "210000008166", "210000008164", "210000008199"]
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
            buttonSystemIds: ["210000008169", "210000008170", "210000008171"]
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
              "210000008176"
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
              "210000000745"
            ]
          },
          {
            menuKey: "safety",
            toolbarTitle: "6. Safety Gear",
            submenuName: "WS 6 - Free Safety Gear",
            sortOrder: 9,
            buttonSystemIds: ["210000008177", "210000008178"]
          },
          {
            menuKey: "bench",
            toolbarTitle: "7. Fleet Parts",
            submenuName: "WS 7 - Fleet Parts",
            sortOrder: 10,
            buttonSystemIds: [
              "210000008179",
              "210000008180",
              "210000008181",
              "210000008182",
              "210000008183",
              "210000008200"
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
    const safetyDescriptions = [];
    const fleetDescriptions = [];
    const fleetConflictDescriptions = [];
    const newPartsDescriptions = [];
    const hideTaxDescriptions = [];
    const hidePriceDescriptions = [];
    const hideQtyDescriptions = [];
    const promptPriceSpecs = [];
    const timedSpecsByDesc = [];
    const allowedWalkInZips = [];
    const zipToCustomerId = {};
    const legacyCustomButtonLabels = [];

    const pushUniqueLower = (arr, str) => {
      if (!str) return;
      const lower = String(str).trim().toLowerCase();
      if (lower && !arr.includes(lower)) {
        arr.push(lower);
      }
    };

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

        if (menu.role === "safetyDistribution") {
          matchStrings.forEach((s) => pushUniqueLower(safetyDescriptions, s));
        } else if (menu.role === "fleetCheckout") {
          matchStrings.forEach((s) => pushUniqueLower(fleetDescriptions, s));
        } else if (menuKey === "newParts") {
          matchStrings.forEach((s) => pushUniqueLower(newPartsDescriptions, s));
        }

        if (menu.disallowInFleetCheckout) {
          // Use exact Lightspeed descriptions & UI names (skipping broad 1-word aliases like "repair" so retail "Tire Repair Kit" is never false-flagged)
          [item.lsDescription, item.name].forEach((s) => pushUniqueLower(fleetConflictDescriptions, s));
        }

        if (menu.hideCartTaxFields) {
          matchStrings.forEach((s) => pushUniqueLower(hideTaxDescriptions, s));
        }
        if (menu.hideCartPriceFields) {
          matchStrings.forEach((s) => pushUniqueLower(hidePriceDescriptions, s));
        }
        if (menu.hideCartQtyField) {
          matchStrings.forEach((s) => pushUniqueLower(hideQtyDescriptions, s));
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
      legacyCustomButtonLabels,
      safetyDescriptions,
      fleetDescriptions,
      fleetConflictDescriptions,
      zeroDollarDescriptions: safetyDescriptions.concat(fleetDescriptions),
      newPartsDescriptions,
      hideTaxDescriptions,
      hidePriceDescriptions,
      hideQtyDescriptions,
      promptPriceSpecs,
      timedSpecsByDesc
    };
  }

  namespace.CONFIG = CONFIG;
  namespace.DERIVED = buildDerivedLookups(CONFIG);
})(typeof globalThis !== "undefined" ? globalThis : this);
