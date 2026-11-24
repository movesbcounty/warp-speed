# Bici Centro — MOVE Warp-Speed Register (Lightspeed Retail R-Series)

**MOVE Warp-Speed** is a Manifest V3 Chrome extension that layers a 7-tile point-of-sale register interface, duration block selectors, in-place custom-price prompts, and anonymous Walk-In ZIP demographic capture on top of **Lightspeed Retail (R-Series)** (`https://us.merchantos.com/register.php*`).

Because this system depends on **both** the browser extension code and specific **Lightspeed BackOffice settings/records**, every BackOffice change made for MOVE Santa Barbara County (`Account ID: 187892`) is documented here and codified in machine-readable form in [`lightspeed-config.json`](lightspeed-config.json).

---

## 1. Repository Files & Runtime Architecture

| File | Role |
| :--- | :--- |
| [`manifest.json`](manifest.json) | Chrome Extension Manifest V3 targeting `https://us.merchantos.com/register.php*` and `https://*.merchantos.com/register.php*` at `document_idle`. |
| [`content.js`](content.js) | Injects `#bici-quick-tile-root` above the Register search bar, drives Lightspeed's native register controls, enforces location-specific discount visibility, cleans up expanded line-item tax/price editors, and calculates timed-block durations. |
| [`styles.css`](styles.css) | Scopes Warp-Speed UI grid/button/prompt styling (`#bici-quick-tile-root`) and hides legacy `Misc.` / `Labor` / `Stand Time` buttons while Warp-Speed is expanded. |
| [`lightspeed-config.json`](lightspeed-config.json) | Machine-readable manifest of every BackOffice setting, Shop ID, Sales Tax, Tax Class, Discount ID, Inventory SKU/Item ID, and Customer ZIP profile required by the extension (suitable as input for an automated installer or verification script). |

### How `content.js` Drives Lightspeed Safely
Lightspeed `register.php` uses two built-in item-add paths with distinct behavior:
1. **Non-Prompt Mapped Items (`Fixed Labor`, `DIY Stand Time`, `$5 Donation`, `Free Safety Gear`, `Fleet Parts`):** Added in a single request via Lightspeed's native `window.merchantos.register.addMultipleUserItems(itemId, qty)`. These normally land collapsed in the cart at their preset catalog price (or `$0.00` for Tiles 6–7); when Lightspeed auto-opens a `$0.00` line-item editor (`tr.edit_row`) on **Free Light Set** (`210000008177`), **Free Helmet** (`210000008178`), or **Fleet Parts**, `content.js` automatically saves/collapses that editor row in-place.
2. **All 10 `$0.00` Price-Prompt Items (`Custom Repair Labor`, `Custom Donation`, `Used Bikes`, `Used Parts`) & Unmapped Retail SKUs (`Tile 5`):** Routed through Lightspeed's native `#add_search_item_text` + `#registerItemSearch` (`addItemSearch`). For `$0.00` SKUs, Lightspeed's backend automatically opens the line editor (`tr.edit_row`), and `content.js` fills `#edit_item_price_<lineId>` with the cashier's entered/preset dollar amount and clicks Lightspeed's native `Save` (`submitInlineEditLine`).
3. **Stateless Right-Sidebar `Select ZIP` & Payment Lock:** On the main register cart screen, `content.js` injects a **`Select ZIP`** button directly above **`Card`** / **`Other payments`** and keeps all payment buttons (plus the Tile 6 `$0.00` distribution completion button) locked (`.bici-payment-locked`) whenever `NO CUSTOMER SELECTED` (`#find_customer_text`) is active. Clicking **`Select ZIP`** opens the in-panel 1-click ZIP selector (`93101`–`93013`, `93454`–`93460`, `00000`, or manual 5-digit entry) to attach `Walk-In, ZIP <zip>` (or staff may select a named customer in Lightspeed's top bar). Once *any* customer is attached, `Select ZIP` automatically disables and Lightspeed's native `Card` and `Other payments` flows unlock. Strictly internal `Tile 7 (Fleet Parts)` `$0.00` checkouts automatically unlock without requiring a Customer ZIP.

---

## 2. Lightspeed BackOffice Configuration Checklist (Required Settings)

Every section below reflects the exact configuration applied in Lightspeed BackOffice for `Account ID: 187892` (also mirrored in `lightspeed-config.json`). When reinstalling at MOVE or setting up a new organization, configure these in order before using the extension in live checkout.

### A. General Options (`Settings -> General Options -> Register Settings`)
URL: `https://us.merchantos.com/?name=admin.views.options&form_name=view&id=1&tab=settings`

| Setting Name | DOM Checkbox ID | Required State | Why It Matters |
| :--- | :--- | :---: | :--- |
| **Create separate sale lines when adding units of the same item** | `#view_separate_sale_lines` (`separate_sale_lines`) | **Checked (`true`)** | **Critical.** Prevents Lightspeed from merging a second `Custom Repair Labor`, `Used Bike`, or `Used Part` SKU onto an existing cart line (`Qty 2+` at the first item's price). Every prompt entry gets its own line and custom price. |
| **Create separate sale lines when adjusting quantities** | `#view_separate_sale_lines_quantity_adjustments` | **Unchecked (`false`)** | Keeps multi-block timed items (e.g., `3 x 10m = 30 mins` repair labor or `2 x 30m` stand time) on one consolidated line instead of splitting them into separate rows. |

### B. Locations, Sales Taxes & Tax Classes
1. **Locations (`Settings -> Locations`):**
   - Shop `1`: **Bici Centro Santa Barbara** -> Sales Tax `1` (`9.25%`)
   - Shop `2`: **Bici Centro Santa Maria** -> Sales Tax `2` (`8.75%`)
   - Shop `3`: **Bici Centro SBCC** -> Sales Tax `1` (`9.25%`)
2. **Sales Taxes (`Settings -> Sales Taxes`):**
   - ID `1`: **`Sales Tax Santa Barbara`** (`9.25%` — standardized from `"Sales Tax SB"`)
   - ID `2`: **`Sales Tax Santa Maria`** (`8.75%`)
   - ID `6`: **`Exempt`** (`0.00%`)
3. **Tax Classes (`Settings -> Tax Classes`):**
   - ID `1`: **`Item`** — taxable retail parts, used bikes, and used parts (with per-item tax unchecked on `$0.00` safety gear and cash donations).
   - ID `4`: **`Labor`** — `0%` non-taxable bicycle service/repair labor, DIY stand time, and Bench & Fleet work logs per CA CDTFA Reg. 1546. *(Note: Legacy SKU `210000007657` `repair` was also updated from Taxable Retail to Non-Taxable `Labor`.)*

### C. Discounts (`Settings -> Discounts` — All Set to `Require Customer: No`)
Dormant legacy discount rules were archived, leaving these **8 active rules**:

| Discount Name | ID | Rate | Scope / Purpose |
| :--- | :-: | :-: | :--- |
| **`Shop / Fleet Use - 100%`** | `19` | 100% | Auto-selected by the Tile 7 banner flow to zero out retail parts used on internal bench/fleet tickets. |
| **`Exact Amount - Tax Discount (SB)`** | `13` | 8.47% | Offsets 9.25% South County tax on round-dollar cash sales. **Hidden in Santa Maria by `content.js`.** |
| **`Exact Amount - Tax Discount (SM)`** | `20` | 8.04% | Offsets 8.75% Santa Maria tax on round-dollar cash sales. **Hidden in SB & SBCC by `content.js`.** |
| **`Community Access - 100%`** | `15` | 100% | 100% walk-in financial-need subsidy waiver. |
| **`Community Access - 50%`** | `16` | 50% | 50% sliding-scale subsidy waiver. |
| **`Partner / Program Referral - 100%`** | `17` | 100% | 100% voucher waiver for partner agencies / MOVE programs. |
| **`Staff / Volunteer - 25%`** | `4` | 25% | Staff and active volunteer discount. |
| **`10% off Promotion`** | `10` | 10% | General 10% promotional discount. |

### D. Catalog Items (`Inventory -> Item Search`)

#### 1. Custom `Type = Non-Inventory` SKUs (23 Active Items Across Tiles 1–4, 6 & 7)

| Tile | Description | Custom SKU | Default Price | Tax | Tax Class | Category | System ID | Item ID |
| :--- | :--- | :--- | :-: | :-: | :-: | :--- | :--- | :-: |
| **1: Labor** | `Labor - Acoustic Bike (10 Min)` | `SVC-ACOUSTIC-10M` | \$10.00 | No | `Labor` (`4`) | `None` | `210000008163` | `7856` |
| **1: Labor** | `Labor - E-Bike / Cargo Bike (10 Min)` | `SVC-EBIKE-10M` | \$15.00 | No | `Labor` (`4`) | `None` | `210000008166` | `7859` |
| **1: Labor** | `Labor - Flat Fix` | `SVC-FLAT-FIX` | \$15.00 | No | `Labor` (`4`) | `None` | `210000008164` | `7857` |
| **1: Labor** | `Labor - Custom Repair Amount` *(Prompt)* | `SVC-CUSTOM-LABOR` | \$0.00 | No | `Labor` (`4`) | `None` | `210000008199` | `7892` |
| **2: DIY/Don.** | `DIY Stand Time - 30 Min` | `DIY-STAND-30M` | \$5.00 | No | `Labor` (`4`) | `Stand Time` | `210000008168` | `7861` |
| **2: DIY/Don.** | `Cash / Register Donation` | `DONATION-5` | \$5.00 | No | `Item` (`1`) | `Donations` | `210000008197` | `7890` |
| **2: DIY/Don.** | `Cash / Register Donation (Custom Amount)` *(Prompt)* | `DONATION-CUSTOM` | \$0.00 | No | `Item` (`1`) | `Donations` | `210000008196` | `7889` |
| **3: Used Bikes** | `Used Bike - Refurbished Adult` *(Prompt)* | `BIKE-USED-ADULT` | \$0.00 | Yes | `Item` (`1`) | `Used Bikes` | `210000008169` | `7862` |
| **3: Used Bikes** | `Used Bike - Refurbished Youth` *(Prompt)* | `BIKE-USED-YOUTH` | \$0.00 | Yes | `Item` (`1`) | `Used Bikes` | `210000008170` | `7863` |
| **3: Used Bikes** | `Used Bike - As-Is Project` *(Prompt)* | `BIKE-AS-IS` | \$0.00 | Yes | `Item` (`1`) | `Used Bikes` | `210000008171` | `7864` |
| **4: Used Parts** | `Used Part - Wheels, Tires & Tubes` *(Prompt)* | `USED-WHEELS-TIRES` | \$0.00 | Yes | `Item` (`1`) | `Used Parts and Accessories` | `210000008172` | `7865` |
| **4: Used Parts** | `Used Part - Drivetrain & Brakes` *(Prompt)* | `USED-DRIVETRAIN-BRAKES` | \$0.00 | Yes | `Item` (`1`) | `Used Parts and Accessories` | `210000008173` | `7866` |
| **4: Used Parts** | `Used Part - Cockpit & Seating` *(Prompt)* | `USED-COCKPIT-SEATING` | \$0.00 | Yes | `Item` (`1`) | `Used Parts and Accessories` | `210000008174` | `7867` |
| **4: Used Parts** | `Used Part - Frames & Forks` *(Prompt)* | `USED-FRAMES-FORKS` | \$0.00 | Yes | `Item` (`1`) | `Used Parts and Accessories` | `210000008175` | `7868` |
| **4: Used Parts** | `Used Part - Small / Bin Hardware` *(Prompt)* | `USED-SMALL-BIN` | \$0.00 | Yes | `Item` (`1`) | `Used Parts and Accessories` | `210000008176` | `7869` |
| **6: Free Safety Gear** | `Safety Light Set - Community Distribution` | `DIST-SAFETY-LIGHTS` | \$0.00 | No | `Item` (`1`) | `Donations` | `210000008177` | `7870` |
| **6: Free Safety Gear** | `Safety Helmet - Community Distribution` | `DIST-SAFETY-HELMET` | \$0.00 | No | `Item` (`1`) | `Donations` | `210000008178` | `7871` |
| **7: Fleet Parts** | `Fleet Maint - Education South County` | `FLEET-EDU-SOUTH-10M` | \$0.00 | No | `Labor` (`4`) | `None` | `210000008180` | `7873` |
| **7: Fleet Parts** | `Fleet Maint - Education North County` | `FLEET-EDU-NORTH-10M` | \$0.00 | No | `Labor` (`4`) | `None` | `210000008181` | `7874` |
| **7: Fleet Parts** | `Fleet Maint - Education SYV` | `FLEET-EDU-SYV-10M` | \$0.00 | No | `Labor` (`4`) | `None` | `210000008182` | `7875` |
| **7: Fleet Parts** | `Fleet Maint - CWA Trishaw Fleet` | `FLEET-CWA-TRISHAW-10M` | \$0.00 | No | `Labor` (`4`) | `None` | `210000008183` | `7876` |
| **7: Fleet Parts** | `Fleet Maint - Bike Valet & Events` | `FLEET-BIKE-VALET-10M` | \$0.00 | No | `Labor` (`4`) | `None` | `210000008200` | `7893` |

#### 2. Tile 5 Counter Staples (`New Parts & Accessories` Inventory SKUs)

| Description | Custom SKU | Price | Tax | System ID |
| :--- | :--- | :-: | :-: | :--- |
| `New Tube 26x1.95-2.125 Schrader` | `Tube 26 SV` | \$5.98 | Yes | `210000000183` |
| `New Tube 700x35-40 Schrader` | `Tube 700 SV` | \$5.98 | Yes | `210000005101` |
| `Park VP-1 Vulcanized Patch Kit` | `VP-1` | \$4.00 | Yes | `210000000799` |
| `Sunlite Standard U-Lock 4x7.75` | `U-Lock` | \$25.00 | Yes | `210000000108` |
| `Retail SBBike Lights Front/Rear Pair` | `Retail Lights` | \$10.00 | Yes | `210000000736` |
| `Shift Cable (Standard)` | `Shift Cable` | \$3.75 | Yes | `210000000013` |
| `Brake Housing (per ft)` | `Brake Housing` | \$3.00 | Yes | `210000000745` |

### E. Anonymous Walk-In ZIP Customer Profiles (`Customers -> Customers`)
- **Customer Type:** `Anonymous ZIP` (`Customer Type ID: 12`, `Customer IDs: 8828–8845`)
- **Profile Naming Convention:** `Walk-In, ZIP <zip>`
  - **South County:** `93101`, `93103`, `93105`, `93108`, `93109`, `93110`, `93111`, `93117`, `93013`
  - **North County & SYV:** `93454`, `93455`, `93458`, `93434`, `93436`, `93427`, `93463`, `93460`
  - **Out of Area:** `00000`

### F. Custom Menus (`Settings -> Custom Menus -> Register: Sale Tab`)
Keep Lightspeed's original 5 buttons (`New Item`, `Misc.`, `Labor`, `Stand Time`, `Gift Card`) intact in BackOffice. The extension hides `#miscButton`, `#laborButton`, and `Stand Time` via CSS only while Warp-Speed is expanded; collapsing the header bar immediately restores standard Lightspeed Register controls as a zero-risk fallback.

---

## 3. Chrome Extension Install & Reload Guide

1. Open `chrome://extensions` in Google Chrome on each POS register terminal.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder (`bici-quick-tile-extension/`).
4. After pulling updates from Git, click the **Reload** icon on the extension card in `chrome://extensions`, then refresh any open `register.php` tab.

---

## 4. Reinstalling or Distributing to Another Organization

Every Lightspeed account assigns its own `itemID`s, `systemSku`s (`2100...`), and `discountID`s. To port **MOVE Warp-Speed** cleanly to a different Lightspeed R-Series account or automate provisioning:

1. **Provision BackOffice from [`lightspeed-config.json`](lightspeed-config.json):**
   - Enable `separate_sale_lines` (`true`) and keep `separate_sale_lines_quantity_adjustments` (`false`) in `Settings -> General Options`.
   - Create the Tax Classes, Discount rules, `Non-Inventory` SKUs, and `Walk-In, ZIP <zip>` customer profiles, recording the newly assigned `System ID`, internal `Item ID`, and `Discount ID` values.
2. **Update Account-Specific IDs in [`content.js`](content.js):**
   - `SUBMENUS`: `code` (`System ID`), `sku`, prices, and labels.
   - `SYSTEM_ID_TO_ITEM_ID`: mapping from each `System ID` to the target account's internal `Item ID`.
   - `isSantaMariaActiveShop()` & `filterLocationSpecificTaxDiscounts()`: shop location names and location-specific tax-offset Discount IDs (`13` and `20` in MOVE's account).
   - `checkAndApplyBenchFleetDiscount()`: internal 100% write-off Discount ID (`19` in MOVE's account).
   - `SOUTH_COUNTY_ZIPS`, `NORTH_COUNTY_ZIPS`, and `OUT_OF_AREA_ZIP`: target organization's local service-area ZIP codes (powers the right-sidebar `Select ZIP` pane).
3. **Future Installer Path:** [`lightspeed-config.json`](lightspeed-config.json) is structured so a standalone setup/verification script (using Lightspeed's Retail API + BackOffice form endpoints) can automatically check and provision these General Options, Tax Classes, Discounts, SKUs, and ZIP Customers against a new account and generate the matching ID map for `content.js`.
