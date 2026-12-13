# MOVE Warp-Speed Register for Lightspeed Retail (R-Series)

**MOVE Warp-Speed** is a zero-build Manifest V3 Chrome extension created by **MOVE Santa Barbara County** for **Bici Centro** community bike shops. It layers a fast, touch-friendly 5-tile point-of-sale interface onto **Lightspeed Retail (R-Series)** (`https://*.merchantos.com/register.php*`)—streamlining mechanic repair labor, DIY stand time, custom-priced used bikes and parts, stocked retail parts, 1-click \$0 checkouts, and universal customer / Walk-In ZIP / Internal Program Fleet capture.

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

### The 5 Register Tiles
- **Service & Repair Labor:** Select a duration (`10 Min` default up to `1.5 Hours`) and click **Acoustic Bike Labor** (\$60/hr = \$10 per 10m) or **E-Bike / Cargo Bike Labor** (\$90/hr = \$15 per 10m) to add the exact block count in one click, or choose **Custom Repair Labor** (`$____`).
- **DIY Stand Time & Donations:** Defaults to `1 Hour` (\$10 = `2 × 30m` blocks) for **DIY Stand Time**, plus a \$5 donation button and a custom-amount **Cash / Register Donation** prompt.
- **Used Bikes & Used Parts:** Opens an in-place price prompt (`$____`) with common dollar presets and a sanitized numeric input—writing the custom price directly into Lightspeed's cart line and collapsing the editor automatically. Includes **`Community Referral Bike`** (\$50 Co-Pay), which prompts for the bike's original hang-tag price (preset or custom numeric entry), charges **\$50.00**, and automatically writes `Original Tag: $X.XX | Referral Subsidy: $Y.YY` into the sale line's `Note`.
- **New Parts:** 1-click access to high-frequency counter staples (tubes, patch kits, U-locks, retail lights, cables, housing). Barcoded helmets, lights, locks, and parts can be scanned or searched normally at any time.

### Universal Customer Rule (`Customer / ZIP` — Walk-In ZIPs, Named Customers & Internal Fleets)
Every register transaction has a Customer attached—with zero exceptions:
- Whenever a sale has no customer attached (`NO CUSTOMER SELECTED`), the extension places an amber **`Customer / ZIP`** button directly above **`Card`** and **`Other payments`** in the right sidebar and locks payment buttons until a customer is attached (showing a Lightspeed-matched dark hover popover and shaking `Customer / ZIP` with a red alert banner if a locked payment button is clicked).
- Clicking **`Customer / ZIP`** opens a compact quick-picker pane containing:
  1. **18 Walk-In Customer ZIP buttons** (`South County`, `North County & Santa Ynez Valley`, and `Outside Santa Barbara County` `00000`, automatically sorting North County first in Santa Maria), turning the sidebar button into **`✓ ZIP <zip>`**.
  2. **Internal Shop & Program Bikes (`Shop Floor Bike`, `Education Fleet` & `CWA Trishaws`)**, attaching `Fleet - Shop Floor Bikes`, `Fleet - Education`, or `Fleet - CWA Trishaws` (`Customer Type: Internal Fleet`) and turning the sidebar button into **`✓ Fleet: <Name>`**.
- Searching and attaching a named customer or a specific school fleet (e.g., `Fleet - Adams School`) in Lightspeed's native **`Search Customers`** bar also satisfies the gate automatically, closing the picker pane and showing **`✓ Customer Set`** or **`✓ Fleet: Adams School`**.

### Free Safety Gear, Subsidized Waivers & Internal Fleet Checkouts (Right-Sidebar \$0 Action Slot)
- **Free Safety Gear & 100%-Subsidized Community Waivers:** Scan or select the specific retail helmet, light set, lock, stand time, or service, attach the recipient's Walk-In ZIP or Customer profile, and apply **`Community Access - 100%`**. Whenever a customer cart with items is discounted to **\$0.00**, Warp-Speed renders a green 1-click **`✓ Complete $0 Sale →`** button directly above **`Card`** in the rightmost payment column and dims `Card` so staff never send a \$0.00 charge to the card terminal.
- **Internal Shop & Program Fleet Tickets (`Fleet - Shop Floor Bikes`, `Fleet - Education`, `Fleet - CWA Trishaws`, `Fleet - <School>`):** Attach the Fleet customer first (showing **`✓ Complete $0 Sale →`** in a disabled state while the cart is empty), then scan/add the **parts** and optional **repair labor** (`Tile 1`) delivered to that sales-floor bike or program fleet (subtracting retail shelf `QOH` and providing Back Office an itemized Lightspeed value sheet). In the rightmost payment column above `Card`, Warp-Speed renders **`Apply 100% Fleet ($0)`** to apply `Discount ID: 19` (`Shop / Fleet Use - 100%`) in the background via `fetch` without flashing Lightspeed's `Apply Discount` screen, then swaps to enabled **`✓ Complete $0 Sale →`** while blocking `DIY Stand Time` and `Donations` from mixing onto Fleet tickets. If a Fleet customer is subsequently removed from a Fleet-discounted cart, Warp-Speed automatically clears `Shop / Fleet Use - 100%` (`None / Clear All`) back to full retail price—and hides `Shop / Fleet Use - 100%` in native discount dropdowns whenever no `Internal Fleet` customer is attached.

### Instant Collapse Fallback & Chrome Toolbar Operating Modes (`Full Mode` / `Safe Mode` / `Off`)
- **Simplified Expanded Cart Rows (Full Mode):** Clicking an item in the cart hides clutter fields (`Employee` across all items and `Tax` / `Tax Class` on Tiles 1–5) via CSS while preserving default form values on save. Clicking an expanded item's description link again saves and collapses the row.
- **Chrome Toolbar Mode Switcher (`popup.html`):** Clicking the **MOVE Warp-Speed** icon in Chrome's browser toolbar lets staff switch anytime between:
  1. **Full Mode (Default):** Standard 5-tile menu with quick price presets, `Customer / ZIP`, and 1-click \$0 checkouts.
  2. **Safe Mode (Backup):** Basic 5-tile menu and header-bar `Customer / ZIP` only. Disables cart-table scraping, `tr.edit_row` field hiding, payment locks, and custom-price timers if Full Mode isn't working properly.
  3. **Off (Standard):** Turns off MOVE Warp-Speed and shows the standard Lightspeed register (exposing Lightspeed's native `Settings -> Custom Menus` toolbar dropdowns if configured).
- **1-Click Header Collapse:** Clicking the top-right chevron button collapses Warp-Speed into a thin bar, restores native toolbar buttons, and unlocks native payment controls immediately.

### How to Complete \$0 Checkouts, Custom Prices & Customer/ZIPs in Safe Mode (or Off Mode)
1. **Completing Any \$0.00 Transaction (`Community Access - 100%` or `Internal Fleet`):**
   - Do **not** click **`Card`** (Lightspeed Payments cannot send a \$0.00 charge to the card terminal).
   - Apply the appropriate 100% discount (`Community Access - 100%` for community/safety-gear waivers, or `Shop / Fleet Use - 100%` for `Fleet - *` tickets) via native **`Apply Discount`** → **`Apply`**.
   - Click **`Other payments`** in the right sidebar (below `Card`) → verify `Total` and `Balance` read **\$0.00** → click **`Finish Sale`**.
2. **Entering a Custom Price (`Used Bikes`, `Used Parts`, `Custom Labor`, `Custom Donation`) in Safe Mode / Off Mode:**
   - Click the item button. Lightspeed adds the \$0.00 SKU and opens its native inline editor row (`tr.edit_row`) in the cart. Type the dollar amount into **`Price`** and click **`Save`** (or press `Enter`).
3. **Attaching a Walk-In ZIP or Internal Fleet in Safe Mode vs. Off Mode:**
   - **In Safe Mode:** Click the amber **`Customer / ZIP`** button in the top-right Warp-Speed header bar and click the 5-digit ZIP or Fleet button.
   - **In Off Mode:** Type `ZIP 93101` or `Fleet - Education` into Lightspeed's **`Search Customers`** box and click **`Search`**.

---

## 2. Installation & Updating (Chrome Web Store & Developer Mode)

### Option A: Official Chrome Web Store Install *(Recommended for Shop Counter PCs)*
MOVE publishes **MOVE Warp-Speed Register** as an official **`Unlisted`** Chrome Web Store extension under publisher **`MOVE Santa Barbara County`**—eliminating Chrome's *"Disable developer mode extensions"* startup warning and pushing future updates to all shop PCs automatically in the background.

1. **Standardize the Counter Browser on Google Chrome:**
   - On the shop PC, open **Google Chrome** (Warp-Speed runs in Chrome, not Firefox or Edge; unpin Firefox/Edge from the counter taskbar and set Chrome's startup page to `https://us.merchantos.com/register.php`).
2. **If Upgrading From an Earlier Unpacked Developer Mode Copy:**
   - Navigate to `chrome://extensions`, click **Remove** on the unpacked `MOVE Warp-Speed Register` card, and toggle **Developer mode** (top-right) **OFF**.
3. **Install & Pin From Chrome Web Store:**
   - Open MOVE's internal `Unlisted` Chrome Web Store link (shared in MOVE's internal POS setup doc / `tech@movesbcounty.org`) and click **Add to Chrome** → **Add extension**.
   - Click the puzzle-piece **Extensions** icon in Chrome's top-right toolbar and click **Pin** next to **MOVE Warp-Speed Register**.
4. **Automatic Updates & Maintainer Release Flow:**
   - Shop PCs receive new versions automatically from the Chrome Web Store—no USB drives or manual reloads required.
   - To publish a new release: bump `"version"` in `manifest.json` and `config.js`, commit, and push a matching `v*` tag (`git tag -a v1.3.x -m "..." && git push origin main --tags`). GitHub Actions runs the full validation/test suite and publishes `move-warp-speed-v1.3.x.zip` under [GitHub Releases](https://github.com/movesbcounty/warp-speed/releases), ready to upload in the Chrome Web Store Developer Dashboard (`Package -> Upload new package`).

### Option B: Local Developer Mode (`Load unpacked`) *(For Development, Pre-Release QA & Offline Backup)*
Keep and use `Load unpacked` when developing new features, adapting this repository for another community bike shop's Lightspeed catalog, or sideloading an emergency offline backup from a [GitHub Release `.zip`](https://github.com/movesbcounty/warp-speed/releases):

1. Clone or extract the repository into a permanent local folder outside `Downloads`:
   - **Windows:** Right-click the `.zip` and click **Extract All...** into `C:\MOVE\bici-quick-tile-extension` *(never point Chrome inside `Downloads` or an unextracted `.zip` preview)*, or run `git clone https://github.com/movesbcounty/warp-speed.git C:\MOVE\bici-quick-tile-extension`.
   - **macOS / Linux:** `git clone https://github.com/movesbcounty/warp-speed.git`
2. Open Google Chrome → `chrome://extensions` → toggle **Developer mode** (top-right) **ON**.
3. Click **Load unpacked** and select the folder directly containing `manifest.json`.
4. Click the puzzle-piece **Extensions** icon in Chrome's toolbar and **Pin** **MOVE Warp-Speed Register**.
5. After pulling local code changes, click **Reload** (`⟳`) on the extension card in `chrome://extensions` and refresh any open `register.php` tab.

---

## 3. Lightspeed BackOffice Setup Checklist

All required BackOffice settings are codified in [`config.js`](config.js) under `backOfficeReference`:

1. **General Options (`Settings -> General Options -> Register Settings`):**
   - **Check (`true`):** *Create separate sale lines when adding units of the same item* (`#view_separate_sale_lines`).
   - **Uncheck (`false`):** *Create separate sale lines when adjusting quantities* (`#view_separate_sale_lines_quantity_adjustments`).
2. **Tax Classes (`Settings -> Tax Classes`):**
   - Configure a `0%` non-taxable **`Labor`** tax class (per CA CDTFA Reg. 1546) for repair labor and DIY stand time, and an **`Item`** tax class for taxable retail goods, used bikes, and used parts (with per-item `Taxable` unchecked on donations).
3. **Discounts (`Settings -> Discounts` — set `Require Customer: No`):**
   - Configure **`Shop / Fleet Use - 100%`** (`ID: 19`) for internal fleet tickets and funder-agnostic subsidy rules (**`Community Access - 100%`** `ID: 15`, **`Community Access - 75%`** `ID: 22`, **`Community Access - 50%`** `ID: 16`, **`Community Access - 25%`** `ID: 23`, **`Staff / Volunteer - 50%`** `ID: 4`, **`10% off Promotion`** `ID: 10`, plus shop-specific exact tax discounts `ID: 13` & `ID: 20`).
4. **Catalog Items (`Inventory -> Item Search`):**
   - Configure the 15 `Non-Inventory` SKUs for timed labor, stand time, donations, \$0.00 custom-price categories, and the \$50 co-pay Community Referral Bike, recording each item's 12-digit **System ID** (`2100...`) and internal **Item ID**.
5. **Customer Types & Quick-Picker Profiles (`Customers -> Customers` & `Customer Types`):**
   - **`Anonymous ZIP` (`Customer Type ID: 12`):** 18 profiles named `Walk-In, ZIP <zip>` (`Customer ID`s `8828`–`8845`).
   - **`Internal Fleet` (`Customer Type ID: 13`):** Internal shop & program profiles named `Fleet - <Name>` (`Fleet - Shop Floor Bikes` `ID: 8856`, `Fleet - Education` `ID: 8850`, `Fleet - CWA Trishaws` `ID: 8851`, plus specific school profiles such as `Fleet - Adams School` added as needed).
6. **Employee Roles (`Settings -> Employee Roles -> Associate`) & Optional Native `Custom Menus`:**
   - Enable **`Sales - Change Prices`** (keeping `Settings - Pricing` unchecked) on the `Associate` role so non-admin cashiers can enter custom prompt prices on \$0.00 Used Bike, Used Part, Labor, and Donation SKUs (cashiers must log out and back in once after changing role permissions).
   - Once all locations run Warp-Speed, wire the 5 matching submenus under `Settings -> Custom Menus` onto **`Register: Sale Tab`** (hidden automatically in Full Mode; active in Off Mode) and **`Work Order`** (`1. Labor`, `4. Used Parts`, `5. New Parts`) so multi-day `Service -> Work Orders` tickets use the same structured SKUs.

---

## 4. Architecture & Developer Customization Guide

The extension requires **no bundler, transpiler, or npm dependencies**. Chrome Manifest V3 loads four focused scripts in order inside `globalThis.BiciWarpSpeed`:

| File | Responsibility |
| :--- | :--- |
| [`manifest.json`](manifest.json) | Chrome Manifest V3 entry point (`storage` permission, browser toolbar `action` popup, `document_start` CSS + `document_end` JS on `https://*.merchantos.com/register.php*`). |
| [`popup.html`](popup.html) / [`popup.js`](popup.js) / [`popup.css`](popup.css) | Host-page-independent Chrome toolbar popup for switching between **Full Mode**, **Safe Mode**, and **Off**. |
| [`config.js`](config.js) | **Single source of truth.** Defines version, branding, timing/TTL constants, shop location rules, Discount IDs, Walk-In ZIP & Fleet Customer profiles, duration bars, all 5 tile menus, and automatically derived lookup maps (`BiciWarpSpeed.DERIVED`). |
| [`core.js`](core.js) | Pure, stateless logic with **zero DOM dependencies**: HTML escaping, currency/duration formatting, price & keystroke sanitization, Walk-In ZIP & `Fleet - *` header parsing, expiring token serialization, and the universal payment-gate/banner state machine (`evaluatePaymentGate`). |
| [`lightspeed-adapter.js`](lightspeed-adapter.js) | Isolates all Lightspeed `register.php` DOM selectors, main-world bridges, cart scraping, inline row editor field hiding, and 8-second TTL cross-page automations behind `safeRun()` error boundaries. |
| [`content.js`](content.js) | Mounts the persistent Warp-Speed shell at the top of the main register column (above `Search Customers`), renders `#bici-qt-body` and the right-sidebar \$0/Fleet action slot, runs GPU FLIP transitions, and manages the `MutationObserver` (ignoring self-mutations). |
| [`styles.css`](styles.css) | Scoped styles for `#bici-quick-tile-root`, the right-sidebar `Customer / ZIP` + \$0/Fleet checkout stack, attention shake, Lightspeed-matched dark hover popovers, and cart-editor field hiding. |

---

## 5. Automated Validation & Testing

```bash
# macOS / Linux:
./tests/run_tests.sh

# Windows (PowerShell or Command Prompt):
py -3 tests\run_tests.py
```

What `./tests/run_tests.sh` executes:
1. **Static Repository Validator ([`tests/validate_repo.py`](tests/validate_repo.py)):** Verifies `manifest.json` & `config.js` version parity (`v1.3.5`), asset existence, balanced braces and zero orphaned `.bici-*` selectors across `styles.css` and `popup.css`, zero dead module exports, and zero leaked test hooks.
2. **CLI Unit Tests ([`tests/unit_tests.js`](tests/unit_tests.js)):** Runs 484 assertions directly in `jsc` or `Node.js` covering 5-tile / 22-SKU catalog integrity, Option 2 `Custom Menus` parity, Walk-In ZIP & `Fleet - *` parsing, \$50 Referral Bike tag-price/subsidy note formatting, 8-second TTL token expiration, and the universal Customer/Fleet payment-gate truth table.
3. **Headless Chrome DOM Integration Suite ([`tests/register_harness.html`](tests/register_harness.html), [`tests/popup_harness.html`](tests/popup_harness.html)):** Runs 15 end-to-end scenarios against mock `register.php` and toolbar popup DOMs.
4. **Manual Counter QA Runbook ([`MANUAL_TEST_SUITE.md`](MANUAL_TEST_SUITE.md)):** Step-by-step 13-test live-register validation checklist (`Cancel Sale`-safe) for verifying builds before shop deployment.
5. **Chrome Web Store Bundle Builder & GitHub Releases CI ([`scripts/build_cws_package.py`](scripts/build_cws_package.py), [`.github/workflows/release.yml`](.github/workflows/release.yml)):** Run `python3 scripts/build_cws_package.py` locally—or push a `v*` tag to GitHub so GitHub Actions runs the full test suite and attaches `move-warp-speed-v<version>.zip` directly to **GitHub Releases** for Chrome Web Store upload.

---

## 6. Troubleshooting

| Symptom | Cause & Resolution |
| :--- | :--- |
| Warp-Speed tiles do not appear at morning shop open | Verify the register was opened in **Google Chrome** (not Firefox or Edge) under the shop Chrome profile, and install from the **Chrome Web Store** (Option A) rather than Developer Mode so Chrome's startup popup never disables the extension. |
| Associate cashier cannot edit `Price` on Used Bikes, Used Parts, or Custom Labor | In Lightspeed BackOffice (`Settings -> Employee Roles -> Associate`), check **Sales - Change Prices** (leave `Settings - Pricing` unchecked), click Save, and have the cashier sign out and back into Lightspeed once. |
| Adding a second Used Bike or Custom Repair Labor merges onto the first line instead of creating a new line | In Lightspeed BackOffice (`Settings -> General Options -> Register Settings`), check **Create separate sale lines when adding units of the same item** and click Save. |
| `Card` and `Other payments` are dimmed and show a header message when clicked | Working as designed when `NO CUSTOMER SELECTED` is active. Click **`Customer / ZIP`** above `Card` (or search/attach a customer or `Fleet - <School>` in the top bar) to unlock payment. |
| Code edits do not appear on `register.php` | Open `chrome://extensions`, click **Reload** on the MOVE Warp-Speed card, and refresh the `register.php` tab. |
| Need immediate access to native Lightspeed `Misc.` or `Labor` buttons | Click the dark **chevron collapse button** in the top-right corner of the Warp-Speed header bar to collapse the overlay and restore all native controls. |
| If a Lightspeed update breaks Full Mode cart or sidebar behavior | Click the pinned **MOVE Warp-Speed** icon in Chrome's browser toolbar and select **Safe Mode** (or **Off**). The open `register.php` tab reloads automatically. |

---

## 7. Appendix: MOVE SBC Reference Catalog (`Account ID: 187892`)

### Active Custom `Non-Inventory` SKUs (15 Items Across Tiles 1–4)

| Tile | UI Label | Lightspeed Description | Custom SKU | Price | Tax Class | System ID | Item ID |
| :--- | :--- | :--- | :--- | :-: | :-: | :--- | :-: |
| **1: Labor** | `Acoustic Bike Labor — 10 Min ($60/hr)` | `Labor - Acoustic Bike (10 Min)` | `SVC-ACOUSTIC-10M` | \$10.00 | `Labor` (`4`) | `210000008163` | `7856` |
| **1: Labor** | `E-Bike / Cargo Bike Labor — 10 Min ($90/hr)` | `Labor - E-Bike / Cargo Bike (10 Min)` | `SVC-EBIKE-10M` | \$15.00 | `Labor` (`4`) | `210000008166` | `7859` |
| **1: Labor** | `Custom Repair Labor` | `Labor - Custom Repair Amount` | `SVC-CUSTOM-LABOR` | Prompt | `Labor` (`4`) | `210000008199` | `7892` |
| **2: DIY** | `DIY Stand Time — 30 Min ($10/hr)` | `DIY Stand Time - 30 Min` | `DIY-STAND-30M` | \$5.00 | `Labor` (`4`) | `210000008168` | `7861` |
| **2: DIY** | `Cash / Register Donation — $5 Block` | `Cash / Register Donation` | `DONATION-5` | \$5.00 | `Item` (`1`, 0%) | `210000008197` | `7890` |
| **2: DIY** | `Cash / Register Donation` | `Cash / Register Donation (Custom Amount)` | `DONATION-CUSTOM` | Prompt | `Item` (`1`, 0%) | `210000008196` | `7889` |
| **3: Used Bikes** | `Refurbished Adult Bike` | `Used Bike - Refurbished Adult` | `BIKE-USED-ADULT` | Prompt | `Item` (`1`) | `210000008169` | `7862` |
| **3: Used Bikes** | `Refurbished Youth Bike` | `Used Bike - Refurbished Youth` | `BIKE-USED-YOUTH` | Prompt | `Item` (`1`) | `210000008170` | `7863` |
| **3: Used Bikes** | `As-Is Project Bike` | `Used Bike - As-Is Project` | `BIKE-AS-IS` | Prompt | `Item` (`1`) | `210000008171` | `7864` |
| **3: Used Bikes** | `Community Referral Bike` | `Used Bike - Community Referral` | `BIKE-COMMUNITY-REFERRAL` | \$50 Co-Pay *(Tag Prompt)* | `Item` (`1`) | `210000008225` | `7918` |
| **4: Used Parts** | `Used Wheels, Tires & Tubes` | `Used Part - Wheels, Tires & Tubes` | `USED-WHEELS-TIRES` | Prompt | `Item` (`1`) | `210000008172` | `7865` |
| **4: Used Parts** | `Used Drivetrain & Brakes` | `Used Part - Drivetrain & Brakes` | `USED-DRIVETRAIN-BRAKES` | Prompt | `Item` (`1`) | `210000008173` | `7866` |
| **4: Used Parts** | `Used Cockpit & Seating` | `Used Part - Cockpit & Seating` | `USED-COCKPIT-SEATING` | Prompt | `Item` (`1`) | `210000008174` | `7867` |
| **4: Used Parts** | `Used Frames & Forks` | `Used Part - Frames & Forks` | `USED-FRAMES-FORKS` | Prompt | `Item` (`1`) | `210000008175` | `7868` |
| **4: Used Parts** | `Small / Bin Hardware` | `Used Part - Small / Bin Hardware` | `USED-SMALL-BIN` | Prompt | `Item` (`1`) | `210000008176` | `7869` |

### Active Discount Rules (9 Rules)

| Discount Name | ID | Rate | Location Visibility |
| :--- | :-: | :-: | :--- |
| `Shop / Fleet Use - 100%` | `19` | 100% | All locations (1-click on `Internal Fleet` tickets; hidden on non-Fleet sales & auto-cleared if Fleet customer removed) |
| `Exact Amount - Tax Discount (SB)` | `13` | 8.47% | Santa Barbara & SBCC only (hidden in Santa Maria) |
| `Exact Amount - Tax Discount (SM)` | `20` | 8.04% | Santa Maria only (hidden in SB & SBCC) |
| `Community Access - 100%` | `15` | 100% | All locations (community subsidies, referrals & free safety gear) |
| `Community Access - 75%` | `22` | 75% | All locations (sliding-scale subsidy) |
| `Community Access - 50%` | `16` | 50% | All locations (sliding-scale subsidy) |
| `Community Access - 25%` | `23` | 25% | All locations (sliding-scale subsidy) |
| `Staff / Volunteer - 50%` | `4` | 50% | All locations |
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

### Quick-Picker Customer Profiles (`Anonymous ZIP` ID `12` & `Internal Fleet` ID `13`)

| Group | Customer Type | Provisioned Profiles (`Customer ID`) |
| :--- | :--- | :--- |
| **South County Walk-In ZIPs (9)** | `Anonymous ZIP` (`12`) | `93013` (`8836`), `93101` (`8828`), `93103` (`8829`), `93105` (`8830`), `93108` (`8831`), `93109` (`8832`), `93110` (`8833`), `93111` (`8834`), `93117` (`8835`) |
| **North County & SYV Walk-In ZIPs (8)** | `Anonymous ZIP` (`12`) | `93427` (`8842`), `93434` (`8840`), `93436` (`8841`), `93454` (`8837`), `93455` (`8838`), `93458` (`8839`), `93460` (`8844`), `93463` (`8843`) |
| **Outside SB County Walk-In ZIP (1)** | `Anonymous ZIP` (`12`) | `00000` (`8845` — Out of Area / Visitor) |
| **Internal Shop & Program Fleets (3 + Schools)** | `Internal Fleet` (`13`) | `Fleet - Shop Floor Bikes` (`8856`), `Fleet - Education` (`8850`), `Fleet - CWA Trishaws` (`8851`), plus specific school fleets (e.g., `Fleet - Adams School`) via `Search Customers` |

---

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 MOVE Santa Barbara County.
