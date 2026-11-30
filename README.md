# MOVE Warp-Speed Register for Lightspeed Retail (R-Series)

**MOVE Warp-Speed** is a zero-build Manifest V3 Chrome extension created by **MOVE Santa Barbara County** for **Bici Centro** community bike shops. It layers a fast, touch-friendly 7-tile point-of-sale interface onto **Lightspeed Retail (R-Series)** (`https://*.merchantos.com/register.php*`)—streamlining mechanic repair labor, DIY stand time, custom-priced used bikes and parts, community safety gear giveaways, internal fleet parts checkouts, and mandatory walk-in customer ZIP capture.

---

## Table of Contents

1. [Features & Counter Workflow Guide](#1-features--counter-workflow-guide)
2. [Installation & Updating](#2-installation--updating)
3. [Lightspeed BackOffice Setup Checklist](#3-lightspeed-backoffice-setup-checklist)
4. [Architecture & Developer Customization Guide](#4-architecture--developer-customization-guide)
5. [Automated Validation & Testing](#5-automated-validation--testing)
6. [Troubleshooting](#6-troubleshooting)
7. [Appendix: MOVE SBC Reference Catalog (`Account ID: 187892`)](#7-appendix-move-sbc-reference-catalog-account-id-187892)

---

## 1. Features & Counter Workflow Guide

### The 7 Register Tiles
- **Service & Repair Labor:** Select a duration (`10 Min` default up to `1.5 Hours`) and click **Acoustic Bike Labor** (\$60/hr) or **E-Bike / Cargo Bike Labor** (\$90/hr) to add the exact block count in one click, or choose **Flat Fix Labor** (\$15) or **Custom Repair Labor** (`$____`).
- **DIY Stand Time & Donations:** Defaults to `1 Hour` (\$10 = `2 × 30m` blocks) for **DIY Stand Time**, plus a \$5 donation button and a custom-amount **Cash / Register Donation** prompt.
- **Used Bikes & Used Parts:** Opens an in-place price prompt (`$____`) with common dollar presets and a sanitized numeric input—writing the custom price directly into Lightspeed's cart line and collapsing the editor automatically.
- **New Parts:** 1-click access to high-frequency counter staples (tubes, patch kits, U-locks, retail lights, cables, housing). Barcoded parts can still be scanned or searched normally at any time.
- **Free Safety Gear:** Logs \$0 community distributions (**Free Light Set**, **Free Helmet**) and shows a 1-click **Complete \$0 Distribution Now →** banner once a customer or Walk-In ZIP is attached.
- **Fleet Parts:** Tracks retail wall parts used on internal program fleets (Education, Cycling Without Age trishaws, Bike Valet) or donated shop floor bike refurbishments (**Shop Floor Bike Refurbishment**). Add the fleet/refurb SKU plus any retail parts used, click **Apply 100% Shop / Fleet Use (\$0)** on the banner to zero out the ticket, and click **Complete \$0 Checkout →**. Internal Fleet Parts checkouts disable `Select ZIP` (`No ZIP (Fleet Use)`) and block mixing with attached customers or customer Labor / Stand Time / Donation / Safety Gear items.

### Mandatory Customer / Walk-In ZIP Capture (`Select ZIP`)
- Whenever a sale has no customer attached (`NO CUSTOMER SELECTED`), the extension places an amber **`Select ZIP`** button directly above **`Card`** and **`Other payments`** in the right sidebar and locks payment buttons until a customer is attached (showing a Lightspeed-matched dark hover popover and shaking `Select ZIP` with a red alert banner if a locked payment button is clicked).
- Clicking **`Select ZIP`** opens a compact 3-row regional ZIP grid (`South County`, `North County & Santa Ynez Valley`, and `Outside Santa Barbara County` `00000`, automatically sorting North County first in Santa Maria) that attaches the corresponding `Walk-In, ZIP <zip>` profile and turns the sidebar button into a green **`✓ ZIP <zip>`** badge.
- Attaching a named customer in Lightspeed's native **Search Customers** bar also satisfies the requirement automatically, closing the ZIP pane, showing **`✓ Customer Set`**, and unlocking payment.

### Instant Collapse Fallback & Chrome Toolbar Operating Modes (`Full` / `Safe Mode` / `Off`)
- **Simplified Expanded Cart Rows (Full Mode):** Clicking an item in the cart hides clutter fields (`Employee` across all items, `Tax` / `Tax Class` on Tiles 1–7, `Price` / `$` / `Discount` on \$0 Tiles 6–7, and `Qty.` on Tile 7 `Fleet Parts` tags) via CSS while preserving default form values on save. Clicking an expanded item's description link again saves and collapses the row.
- **Chrome Toolbar Mode Switcher (`popup.html` — Works Even If Lightspeed Changes Its Page Layout):** Clicking the **MOVE Warp-Speed** icon in Chrome's browser toolbar lets staff switch anytime between:
  1. **Full Mode (Recommended Default):** Complete 7-tile UI, mandatory `Select ZIP` gate, simplified cart rows, custom price presets, and 1-click \$0 Fleet/Safety checkouts.
  2. **Safe Mode (Thin Launcher):** Disables all cart-table scraping, `tr.edit_row` field hiding, payment locks, and custom-price timers—keeping only the 7-tile launcher, a header-bar `Select ZIP` button (direct `select_customer` URL), and a fallback mount point if Lightspeed updates its DOM.
  3. **Off (Stock Lightspeed):** Completely disables Warp-Speed so standard Lightspeed Register (and optional native `Settings -> Custom Menus` dropdowns, staged in `../option2-native-custom-menus/`) runs untouched.
- **1-Click Header Collapse:** Clicking the top-right chevron button collapses Warp-Speed into a thin bar, restores native toolbar buttons, and unlocks native payment controls immediately.

### How to Complete \$0 Checkouts, Custom Prices & ZIPs in Safe Mode (or Off Mode)
Because **Safe Mode** (and **Off Mode**) intentionally disables the 1-click Full Mode banners (`Apply 100% Shop / Fleet Use ($0)` and `Complete $0 Checkout →`) and custom-price modal, use Lightspeed's native controls for those steps:

1. **Completing Any \$0.00 Transaction (`Free Safety Gear` or `100% Discounted Sale`):**
   - Do **not** click **`Card`** (Lightspeed Payments cannot send a \$0.00 charge to the card terminal).
   - Click **`Other payments`** in the right sidebar (directly below `Card`) to open the Payment screen (`register.php?form_name=payment`).
   - Verify `Total` and `Balance` read **\$0.00**, then click **`Finish Sale`** (no tender type or cash amount entry is required when Balance is \$0.00).
2. **Completing an Internal `Fleet Parts` Checkout in Safe Mode / Off Mode:**
   - Leave the customer blank (`NO CUSTOMER SELECTED`).
   - Click **`7. Fleet Parts`** and select the program fleet tag (e.g., `Education Fleet — South County`), then scan or add any retail parts used.
   - If retail parts were added (Total > \$0.00), click Lightspeed's native **`Apply Discount`** button on the gray toolbar above the cart → select **`Shop / Fleet Use - 100%`** → click **`Apply`** (bringing `Total` to **\$0.00**).
   - Click **`Other payments`** → **`Finish Sale`**.
3. **Entering a Custom Price (`Used Bikes`, `Used Parts`, `Custom Labor`, `Custom Donation`) in Safe Mode / Off Mode:**
   - Click the item button. Lightspeed adds the \$0.00 SKU and automatically opens its native inline editor row (`tr.edit_row`) in the cart (if collapsed, click the item's blue description link in the cart to expand it).
   - Type the dollar amount into Lightspeed's **`Price`** box and click **`Save`** (or press `Enter`).
4. **Attaching a Walk-In Customer ZIP in Safe Mode vs. Off Mode:**
   - **In Safe Mode:** Click the amber **`Select ZIP`** button inside the top-right Warp-Speed header bar and click the customer's 5-digit ZIP pill.
   - **In Off Mode:** Type `ZIP 93101` (or any 5-digit Walk-In ZIP) into Lightspeed's **`Search Customers`** box and click **`Search`**.

---

## 2. Installation & Updating (Windows Shop PCs & macOS)

### Installing on a Windows Counter PC (Santa Barbara & Santa Maria)
1. Create a permanent local folder outside `Downloads`—for example, `C:\MOVE\bici-quick-tile-extension`.
   - **If installing from a GitHub `.zip` download:** Right-click the `.zip` file and click **Extract All...** into `C:\MOVE\bici-quick-tile-extension` first. *(Never point Chrome at `Downloads` or inside Windows Explorer's unextracted `.zip` preview, or the extension will break if `Downloads` is cleaned out.)*
   - **If installing with Git for Windows:** Run `git clone <repo-url> C:\MOVE\bici-quick-tile-extension`.
2. Open Google Chrome on the counter PC and navigate to `chrome://extensions`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select `C:\MOVE\bici-quick-tile-extension` (the folder directly containing `manifest.json`).
5. **Pin the Toolbar Icon:** Click the puzzle-piece **Extensions** icon in Chrome's top-right toolbar and click the **Pin** icon next to **MOVE Warp-Speed Register** so shop staff can open the `Full Mode` / `Safe Mode` / `Off` switcher in one click.
6. **Updating later:** Pull or copy updated files into `C:\MOVE\bici-quick-tile-extension`, click the **Reload** icon (`⟳`) on the MOVE Warp-Speed card in `chrome://extensions`, and press `F5` on the open Lightspeed `register.php` tab.

### Installing on macOS / Linux
1. Clone or unzip this repository into a permanent folder.
2. Open Google Chrome → `chrome://extensions` → enable **Developer mode** → click **Load unpacked** and select this folder (`bici-quick-tile-extension/`).
3. Click the puzzle-piece **Extensions** icon in Chrome's toolbar and **Pin** **MOVE Warp-Speed Register**.
4. After pulling updates, click **Reload** in `chrome://extensions` and refresh any open `register.php` tab.

---

## 3. Lightspeed BackOffice Setup Checklist

Because the extension drives Lightspeed's native register controls, the target Lightspeed Retail (R-Series) account must be configured with the settings below (all codified in [`config.js`](config.js) under `backOfficeReference`):

1. **General Options (`Settings -> General Options -> Register Settings`):**
   - **Check (`true`):** *Create separate sale lines when adding units of the same item* (`#view_separate_sale_lines`). **Required** so adding two custom-priced items of the same category SKU (e.g., two Refurbished Adult Bikes) creates two distinct `Qty 1` lines rather than merging them at the first item's price.
   - **Uncheck (`false`):** *Create separate sale lines when adjusting quantities* (`#view_separate_sale_lines_quantity_adjustments`). Keeps multi-block timed items (e.g., `3 × 10m` labor) consolidated on a single line.
2. **Tax Classes (`Settings -> Tax Classes`):**
   - Configure a `0%` non-taxable **`Labor`** tax class (per CA CDTFA Reg. 1546) for repair labor, DIY stand time, and internal fleet checkouts, and an **`Item`** tax class for taxable retail goods, used bikes, and used parts (with per-item `Taxable` unchecked on \$0.00 safety gear and donations).
3. **Discounts (`Settings -> Discounts` — set `Require Customer: No`):**
   - Create a 100% internal write-off rule (**`Shop / Fleet Use - 100%`**) and funder-agnostic subsidy rules (e.g., **`Community Access - 100%`**, **`Community Access - 50%`**, **`Partner / Program Referral - 100%`**). Keep POS discount names operational and funder-agnostic so Finance/Development can map discounts to grants in back-end reporting.
4. **Catalog Items (`Inventory -> Item Search`):**
   - Create `Non-Inventory` SKUs for timed labor, stand time, donations, \$0.00 custom-price categories, free safety gear, and internal fleet tags. Record each item's 12-digit **System ID** (`2100...`) and internal **Item ID** (visible in the browser URL `id=<itemId>` when viewing the item in BackOffice).
5. **Anonymous Walk-In ZIP Profiles (`Customers -> Customers`):**
   - Create one customer profile per local ZIP code named **`Walk-In, ZIP <zip>`** (e.g., `First Name: Walk-In`, `Last Name: ZIP 93101`) assigned to customer type `Anonymous ZIP`. Recording each profile's `customerId` in `config.js` enables 1-step `register.php?form_name=select_customer&customer_id=<id>` attachment (immune to Lightspeed's `Delete All` -> `ajax_forms.php` form-action bug, which the adapter also heals automatically).

---

## 4. Architecture & Developer Customization Guide

The extension requires **no bundler, transpiler, or npm dependencies**. Chrome Manifest V3 loads four focused scripts in order inside a shared isolated-world namespace (`globalThis.BiciWarpSpeed`):

| File | Responsibility |
| :--- | :--- |
| [`manifest.json`](manifest.json) | Chrome Manifest V3 entry point (`storage` permission, browser toolbar `action` popup, `document_start` CSS + `document_end` JS on `https://*.merchantos.com/register.php*`). |
| [`popup.html`](popup.html) / [`popup.js`](popup.js) / [`popup.css`](popup.css) | Host-page-independent Chrome toolbar popup for switching between **Full Mode**, **Safe Mode**, and **Off** (reloading open Register tabs cleanly via `chrome.storage.onChanged`). |
| [`config.js`](config.js) | **Single source of truth.** Defines version, branding, timing/TTL constants, shop location rules, Discount IDs, ZIP lists, duration bars, all 7 tile menus, and automatically derived lookup maps (`BiciWarpSpeed.DERIVED`). |
| [`core.js`](core.js) | Pure, stateless logic with **zero DOM dependencies**: HTML escaping, currency/duration formatting, price & keystroke sanitization, ZIP validation, expiring token serialization, and the payment-lock/banner state machine (`evaluatePaymentGate`). |
| [`lightspeed-adapter.js`](lightspeed-adapter.js) | Isolates all Lightspeed `register.php` DOM selectors, main-world bridges, cart scraping, inline row editor field hiding, and 8-second TTL cross-page automations behind `safeRun()` error boundaries. |
| [`content.js`](content.js) | Mounts the persistent Warp-Speed shell once, renders `#bici-qt-body`, handles all UI interactions via a single delegated listener, runs GPU FLIP transitions, and manages the `MutationObserver` (ignoring self-mutations). |
| [`styles.css`](styles.css) | Scoped styles for `#bici-quick-tile-root`, the right-sidebar `Select ZIP` button & attention shake, Lightspeed-matched dark hover popovers, and cart-editor field hiding. |

### How Item Addition & Price Prompts Work Under the Hood
Lightspeed `register.php` exposes two distinct item-add mechanisms:
1. **Fixed-Price Mapped SKUs (`itemId` present, `promptPrice` false):** Added in a single call via `window.merchantos.register.addMultipleUserItems(itemId, qty)` through a hardened numeric-only main-world bridge in [`lightspeed-adapter.js`](lightspeed-adapter.js). Lightspeed inserts these rows directly in collapsed state (`tr.popdisplay_line`) with the exact block quantity.
2. **Custom-Price Prompt SKUs (`promptPrice: true`, catalog price \$0.00) & Unmapped Retail SKUs (`itemId: null`):** Submitted through Lightspeed's `#add_search_item_text` search bar (`addItemSearch`). When Lightspeed adds a \$0.00 item via search, it automatically opens an inline `tr.edit_row` editor; [`lightspeed-adapter.js`](lightspeed-adapter.js) verifies the row's `itemId`, populates `input[name="edit_item_price"]`, and clicks `Save` (`submitInlineEditLine`).

### Safety Invariants
- **Expiring Cross-Page Tokens + \$0.00 Balance Check:** Both 1-click cross-page helpers (`Apply 100% Shop / Fleet Use` and `Complete $0 Checkout`) write JSON tokens to `sessionStorage` with an **8-second TTL** (`crossPageActionTtlMs`) and immediately consume them. On the Payment screen, [`lightspeed-adapter.js`](lightspeed-adapter.js) also verifies that no positive dollar `Total` or `Balance` appears on the page before clicking `Finish Sale`, preventing an interrupted navigation from ever firing later on a paid sale.
- **Internal-Control Checkout Guards:** (1) `Fleet Parts` checkouts automatically disable `Select ZIP` and block payment if a customer/ZIP or customer-service/donation/giveaway item is in the cart (preventing demographic pollution or accidental 100% write-offs on customer sales); (2) custom-price prompt SKUs (`Used Bikes`, `Used Parts`, `Custom Labor`, `Custom Donation`) lock payment if sitting in the cart at a raw \$0 unit price without an entered retail price.
- **Porting to Another Shop:** Edit **only [`config.js`](config.js)**—update `branding`, `locationRules` (shop name keyword and Discount IDs), `zipCapture`, and `menus` (`systemId`, `itemId`, `sku`, `unitPrice`, `presets`). All derived matchers update automatically.

---

## 5. Automated Validation & Testing

The [`tests/`](tests/) directory (ignored by Chrome at runtime) contains a cross-platform validation and test suite ([`tests/run_tests.py`](tests/run_tests.py)) that runs in ~6 seconds across **Windows**, **macOS**, and **Linux** using Python 3, Node.js (or macOS `jsc`), and Google Chrome:

```bash
# macOS / Linux:
./tests/run_tests.sh

# Windows (PowerShell or Command Prompt):
py -3 tests\run_tests.py
```

What `./tests/run_tests.sh` executes:
1. **Static Repository Validator ([`tests/validate_repo.py`](tests/validate_repo.py)):** Verifies `manifest.json` validity, `"storage"` permission, `popup.html` & content-script asset existence, version parity between `manifest.json` and `config.js`, balanced braces and zero orphaned `.bici-*` selectors across `styles.css` and `popup.css`, zero dead module exports, zero leaked test hooks/selectors, and absence of machine-specific paths or hardcoded staff names.
2. **CLI Unit Tests ([`tests/unit_tests.js`](tests/unit_tests.js)):** Runs 500+ fast assertions directly in `jsc` or `Node.js` covering catalog integrity, Option 2 `Custom Menus` 30-SKU parity, operating-mode normalization, derived lookup maps, HTML escaping, duration formatting, price/keystroke validation, Walk-In ZIP allowlist & ordering, 8-second TTL token expiration, and the 14-state payment-gate/banner truth table.
3. **Headless Chrome DOM Integration Suite ([`tests/register_harness.html`](tests/register_harness.html), [`tests/popup_harness.html`](tests/popup_harness.html)):** Runs 15 end-to-end scenarios against mock `register.php` and toolbar popup DOMs (full 7-tile checkout, custom-price inline `edit_row` save, `Employee`/`Tax` hiding, toast survival, `Select ZIP` lock/unlock, native customer auto-close, Santa Maria location sorting & tax-discount filtering, `Fleet Parts` 100% discount loop, Fleet/Customer/Unpriced-SKU guards, **Safe Mode** standard & broken-DOM fallback mounting, **Off Mode** & live reload hook, **Toolbar Popup** mode persistence, `Escape` navigation, and Payment-page TTL/non-zero balance blocking).

---

## 6. Troubleshooting

| Symptom | Cause & Resolution |
| :--- | :--- |
| Adding a second Used Bike or Custom Repair Labor merges onto the first line instead of creating a new line | In Lightspeed BackOffice (`Settings -> General Options -> Register Settings`), check **Create separate sale lines when adding units of the same item** and click Save. |
| `Card` and `Other payments` are dimmed and show a header message when clicked | Working as designed when `NO CUSTOMER SELECTED` is active. Click **`Select ZIP`** above `Card` (or search/attach a named customer in the top bar) to unlock payment. |
| Clicking a ZIP in `Select ZIP` opens Lightspeed's customer search results without attaching | Verify that a customer profile named `Walk-In, ZIP <zip>` (exact 5-digit ZIP) exists in `Customers -> Customers` and is not duplicated. |
| Code edits do not appear on `register.php` | Open `chrome://extensions`, click **Reload** on the MOVE Warp-Speed card, and refresh the `register.php` tab. |
| Need immediate access to native Lightspeed `Misc.` or `Labor` buttons | Click the dark **chevron collapse button** in the top-right corner of the Warp-Speed header bar to collapse the overlay and restore all native controls. |
| Need to complete a \$0 transaction (`Free Safety Gear` or `Fleet Parts`) while in **Safe Mode** or **Off Mode** | For `Fleet Parts` with retail items, click native **`Apply Discount`** → **`Shop / Fleet Use - 100%`** → **`Apply`** first. Then on any \$0.00 ticket, click **`Other payments`** (below `Card`) → **`Finish Sale`**. |
| If a Lightspeed update breaks Full Mode cart or sidebar behavior | Click the pinned **MOVE Warp-Speed** icon in Chrome's browser toolbar and select **Safe Mode (Thin Launcher)** (or **Off**). The open `register.php` tab reloads automatically. |

---

## 7. Appendix: MOVE SBC Reference Catalog (`Account ID: 187892`)

### Active Custom `Non-Inventory` SKUs (23 Items)

| Tile | UI Label | Lightspeed Description | Custom SKU | Price | Tax Class | System ID | Item ID |
| :--- | :--- | :--- | :--- | :-: | :-: | :--- | :-: |
| **1: Labor** | `Acoustic Bike Labor — 10 Min ($60/hr)` | `Labor - Acoustic Bike (10 Min)` | `SVC-ACOUSTIC-10M` | \$10.00 | `Labor` (`4`) | `210000008163` | `7856` |
| **1: Labor** | `E-Bike / Cargo Bike Labor — 10 Min ($90/hr)` | `Labor - E-Bike / Cargo Bike (10 Min)` | `SVC-EBIKE-10M` | \$15.00 | `Labor` (`4`) | `210000008166` | `7859` |
| **1: Labor** | `Flat Fix Labor` | `Labor - Flat Fix` | `SVC-FLAT-FIX` | \$15.00 | `Labor` (`4`) | `210000008164` | `7857` |
| **1: Labor** | `Custom Repair Labor` | `Labor - Custom Repair Amount` | `SVC-CUSTOM-LABOR` | Prompt | `Labor` (`4`) | `210000008199` | `7892` |
| **2: DIY** | `DIY Stand Time — 30 Min ($10/hr)` | `DIY Stand Time - 30 Min` | `DIY-STAND-30M` | \$5.00 | `Labor` (`4`) | `210000008168` | `7861` |
| **2: DIY** | `Cash / Register Donation — $5 Block` | `Cash / Register Donation` | `DONATION-5` | \$5.00 | `Item` (`1`, 0%) | `210000008197` | `7890` |
| **2: DIY** | `Cash / Register Donation` | `Cash / Register Donation (Custom Amount)` | `DONATION-CUSTOM` | Prompt | `Item` (`1`, 0%) | `210000008196` | `7889` |
| **3: Used Bikes** | `Refurbished Adult Bike` | `Used Bike - Refurbished Adult` | `BIKE-USED-ADULT` | Prompt | `Item` (`1`) | `210000008169` | `7862` |
| **3: Used Bikes** | `Refurbished Youth Bike` | `Used Bike - Refurbished Youth` | `BIKE-USED-YOUTH` | Prompt | `Item` (`1`) | `210000008170` | `7863` |
| **3: Used Bikes** | `As-Is Project Bike` | `Used Bike - As-Is Project` | `BIKE-AS-IS` | Prompt | `Item` (`1`) | `210000008171` | `7864` |
| **4: Used Parts** | `Used Wheels, Tires & Tubes` | `Used Part - Wheels, Tires & Tubes` | `USED-WHEELS-TIRES` | Prompt | `Item` (`1`) | `210000008172` | `7865` |
| **4: Used Parts** | `Used Drivetrain & Brakes` | `Used Part - Drivetrain & Brakes` | `USED-DRIVETRAIN-BRAKES` | Prompt | `Item` (`1`) | `210000008173` | `7866` |
| **4: Used Parts** | `Used Cockpit & Seating` | `Used Part - Cockpit & Seating` | `USED-COCKPIT-SEATING` | Prompt | `Item` (`1`) | `210000008174` | `7867` |
| **4: Used Parts** | `Used Frames & Forks` | `Used Part - Frames & Forks` | `USED-FRAMES-FORKS` | Prompt | `Item` (`1`) | `210000008175` | `7868` |
| **4: Used Parts** | `Small / Bin Hardware` | `Used Part - Small / Bin Hardware` | `USED-SMALL-BIN` | Prompt | `Item` (`1`) | `210000008176` | `7869` |
| **6: Safety Gear** | `Free Light Set` | `Safety Light Set - Community Distribution` | `DIST-SAFETY-LIGHTS` | \$0.00 | `Item` (`1`, 0%) | `210000008177` | `7870` |
| **6: Safety Gear** | `Free Helmet` | `Safety Helmet - Community Distribution` | `DIST-SAFETY-HELMET` | \$0.00 | `Item` (`1`, 0%) | `210000008178` | `7871` |
| **7: Fleet Parts** | `Shop Floor Bike Refurbishment` | `Bench Work - Floor Bike Refurbishment` | `BENCH-FLOOR-REFURB` | \$0.00 | `Labor` (`4`) | `210000008179` | `7872` |
| **7: Fleet Parts** | `Education Fleet — South County` | `Fleet Maint - Education South County` | `FLEET-EDU-SOUTH` | \$0.00 | `Labor` (`4`) | `210000008180` | `7873` |
| **7: Fleet Parts** | `Education Fleet — North County` | `Fleet Maint - Education North County` | `FLEET-EDU-NORTH` | \$0.00 | `Labor` (`4`) | `210000008181` | `7874` |
| **7: Fleet Parts** | `Education Fleet — Santa Ynez Valley` | `Fleet Maint - Education SYV` | `FLEET-EDU-SYV` | \$0.00 | `Labor` (`4`) | `210000008182` | `7875` |
| **7: Fleet Parts** | `Cycling Without Age — Trishaw Fleet` | `Fleet Maint - CWA Trishaw Fleet` | `FLEET-CWA-TRISHAW` | \$0.00 | `Labor` (`4`) | `210000008183` | `7876` |
| **7: Fleet Parts** | `Bike Valet & Events Fleet` | `Fleet Maint - Bike Valet & Events` | `FLEET-VALET-EVENTS` | \$0.00 | `Labor` (`4`) | `210000008200` | `7893` |

### Active Discount Rules (8 Rules)

| Discount Name | ID | Rate | Location Visibility |
| :--- | :-: | :-: | :--- |
| `Shop / Fleet Use - 100%` | `19` | 100% | All locations (auto-applied by Tile 7 banner) |
| `Exact Amount - Tax Discount (SB)` | `13` | 8.47% | Santa Barbara & SBCC only (hidden in Santa Maria) |
| `Exact Amount - Tax Discount (SM)` | `20` | 8.04% | Santa Maria only (hidden in SB & SBCC) |
| `Community Access - 100%` | `15` | 100% | All locations |
| `Community Access - 50%` | `16` | 50% | All locations |
| `Partner / Program Referral - 100%` | `17` | 100% | All locations |
| `Staff / Volunteer - 25%` | `4` | 25% | All locations |
| `10% off Promotion` | `10` | 10% | All locations |

### Active Retail Staples in Tile 5 (`New Parts` — 7 Items)

| UI Label | Lightspeed Description | Custom SKU | Price | Tax Class | System ID |
| :--- | :--- | :--- | :-: | :-: | :--- |
| `New Tube 26x1.95-2.125 Schrader` | `Tube Sunlt 26x1.95-2.125` | `Tube 26 SV` | \$5.98 | `Item` (`1`) | `210000000183` |
| `New Tube 700x35-40 Schrader` | `Tubes Sunlt Utilit 700x35-40` | `Tube 700 SV` | \$5.98 | `Item` (`1`) | `210000005101` |
| `Park VP-1 Vulcanized Patch Kit` | `Tire Part Park Vp-1` | `VP-1` | \$4.00 | `Item` (`1`) | `210000000799` |
| `Sunlite Standard U-Lock 4x7.75` | `Lock Sunlt U Std` | `U-Lock` | \$25.00 | `Item` (`1`) | `210000000108` |
| `Lights Front/Rear Pair` | `Lights Front/Rear Pair` | `Retail Lights` | \$10.00 | `Item` (`1`) | `210000000736` |
| `Shift Cable (Standard)` | `Shift Cable` | `Shift Cable` | \$3.75 | `Item` (`1`) | `210000000013` |
| `Brake Housing (per ft)` | `Brake Housing /Ft` | `Brake Housing` | \$3.00 | `Item` (`1`) | `210000000745` |

### Anonymous Walk-In Customer ZIP Profiles (`Customer Type ID: 12` — 18 Profiles)

| Region | Walk-In ZIP (`Customer ID`) Mapping |
| :--- | :--- |
| **South County (9)** | `93013` (`8836`), `93101` (`8828`), `93103` (`8829`), `93105` (`8830`), `93108` (`8831`), `93109` (`8832`), `93110` (`8833`), `93111` (`8834`), `93117` (`8835`) |
| **North County & SYV (8)** | `93427` (`8842`), `93434` (`8840`), `93436` (`8841`), `93454` (`8837`), `93455` (`8838`), `93458` (`8839`), `93460` (`8844`), `93463` (`8843`) |
| **Outside SB County (1)** | `00000` (`8845` — Out of Area / Visitor) |

---

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 MOVE Santa Barbara County.
