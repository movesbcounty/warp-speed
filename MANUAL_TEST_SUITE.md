# MOVE Warp-Speed (`v1.3.12`) — Manual QA & Pilot Readiness Test Suite

**Target System:** Lightspeed Retail (R-Series) Register (`https://us.merchantos.com/register.php`) in **Google Chrome** or **Mozilla Firefox (142+)**  
**Extension Build:** `MOVE Warp-Speed v1.3.12`  
**Estimated Run Time:** approx. 12–15 minutes

---

## ⚠️ Pre-Flight Live-Register Safety Rules (Read First)

1. **Never Test on an Active Shop's Register During Open Hours:** In Lightspeed R-Series, `Register 1` at each location shares live server-side cart state across all logged-in browser tabs.
   * **Bici Centro Santa Barbara (Haley St.):** Open Tue–Fri `11:30 AM – 5:30 PM`, Sat `12:00 PM – 4:00 PM` *(Closed Sun–Mon)*
   * **Bici Centro Santa Maria:** Open Mon, Tue, Thu, Fri `11:00 AM – 5:00 PM`, Sat `10:00 AM – 3:00 PM` *(Closed Wed & Sun)*
   * **Bici Centro SBCC:** Open Mon–Thu `10:00 AM – 2:00 PM` during school semesters *(Closed Fri–Sun and after 2:00 PM)*
   * **Tip:** If testing while Santa Barbara and Santa Maria are open (e.g., Thu after `2:00 PM` or Fri afternoon), switch your Lightspeed session to **`Bici Centro SBCC -> Register 1`** first.
2. **End Every Test With `Cancel Sale` (Zero QBO / Shogo Footprint):** Tests **1–12** verify every UI flow, discount, and guardrail **without** clicking `Finish Sale`, leaving zero test receipts in Lightspeed or QuickBooks. Only run optional **Test 13** if you specifically want to verify final receipt completion on a \$0 ticket.
3. **Reload Extension Before Starting:** In Chrome (`chrome://extensions`) or Firefox (`about:addons` / `about:debugging#/runtime/this-firefox`), confirm **MOVE Warp-Speed Register** shows version **`1.3.12`** (reload if testing a local unpacked build), refresh `register.php`, confirm the toolbar icon is set to **`Full Mode`**, and confirm the cart is empty (`NO CUSTOMER SELECTED`, **\$0.00** Total).

---

## Test Checklist Summary

| # | Test Case | Focus Area | Pass / Fail |
| :-: | :--- | :--- | :-: |
| **1** | Top-Mount Layout, Hidden Legacy Buttons & Locked Payment Gate | Layout & Universal Customer Rule | [ ] |
| **2** | Timed Repair Labor, Live Duration Badges & Tax Separation | `Tile 1` + `Tile 5` + `0%` Labor Tax | [ ] |
| **3** | Custom Price Presets, Separate Sale Lines & Simplified Cart Editor | `Tile 3` + `#view_separate_sale_lines` | [ ] |
| **4** | Walk-In ZIP Picker & Paid Checkout Unlock | `Customer / ZIP` (`Anonymous ZIP`) | [ ] |
| **5** | Empty-Cart Regression & Native `Search Customers` Auto-Close | Empty Cart & Named Customer | [ ] |
| **6** | Subsidized / Safety Gear \$0 Flow & Dimmed `Card` Protection | `Community Access - 100%` | [ ] |
| **7** | Internal Fleet Happy Path & Zero-Flash Background Discount | `Education Fleet` + `ID: 19` Fetch | [ ] |
| **8** | Orphaned Fleet-Discount Auto-Clear (`Remove Fleet` → `93109`) | Internal-Control Safeguard | [ ] |
| **9** | Specific School Fleet Prefix Recognition (`Fleet - <School>`) | `Search Customers` Fleet Detection | [ ] |
| **10** | Mistake Guards (`Fleet + Donation` Conflict & Unpriced \$0 Item) | Red Sidebar Conflict Alerts | [ ] |
| **11** | Santa Maria Regional ZIP Ordering & Tax-Discount Filtering | Location Awareness | [ ] |
| **12** | Escape Hatches (`Esc` Key, Collapse `^`, `Safe Mode` & `Off`) | Resilience & Backup Modes | [ ] |
| **13** | *(Optional)* End-to-End \$0 Sale Completion (`Finish Sale`) | Cross-Page Payment Auto-Finish | [ ] |

---

## Step-by-Step Manual Test Procedures

### Test 1: Top-Mount Layout, Hidden Legacy Buttons & Locked Payment Gate
* **Setup:** Empty cart, `NO CUSTOMER SELECTED`, `Full Mode` expanded.
* **Steps & Expected Results:**
  1. [ ] **Vertical Hierarchy:** Confirm **MOVE Warp-Speed** sits at the very top of the main column, with the gray **`NO CUSTOMER SELECTED | Search Customers`** bar directly below it, the green **`Item | Search`** bar below that, and the Cart table underneath.
  2. [ ] **Toolbar Cleanup:** Confirm legacy **`Misc.`**, **`Labor`**, and **`Stand Time`** buttons are hidden on the green `Item` bar, while `Item`, `Search`, `+ New`, and `Gift Card` remain visible.
  3. [ ] **Right Sidebar Gate:** Confirm amber **`Customer / ZIP`** sits directly above **`Card`** and **`Other payments`**, and both `Card` and `Other payments` appear dimmed.
  4. [ ] **Hover & Locked Click:** Hover over dimmed **`Card`** → confirm Lightspeed-styled dark popover reads *"Click 'Customer / ZIP' (or Search Customers) to enable payment."* Click dimmed **`Card`** → confirm checkout is blocked, a red toast appears in the Warp-Speed header, and **`Customer / ZIP`** shakes with a red focus ring.

---

### Test 2: Timed Repair Labor, Live Duration Badges & Tax Separation
* **Setup:** Continuing from Test 1 (`NO CUSTOMER SELECTED`).
* **Steps & Expected Results:**
  1. [ ] Click **`Service & Repair Labor`** → click **`20 Min`** on the segmented duration bar → click **Acoustic Bike Labor — 20 Min (\$60/hr)**.
  2. [ ] Confirm **1 collapsed row** appears in the cart with `Qty = 2`, a blue **`× 10m = 20 mins`** badge next to `Qty`, `Tax = No` (**\$0.00** tax), **Subtotal = \$20.00**, and the duration bar resets back to **`10 Min`**.
  3. [ ] Change `Qty` in the cart row from `2` to `3` and press `Tab`/`Enter` → confirm the blue badge updates live to **`× 10m = 30 mins`** (\$30.00).
  4. [ ] Click the Back arrow (`←`) → click **`New Parts`** → click **`Tube 26x1.95-2.125 Schrader`** (\$5.98).
  5. [ ] Check the right-sidebar Totals: confirm sales tax applies **only** to the \$5.98 tube (\$0.55 tax in SB = \$36.53 Total), leaving the \$30.00 labor untaxed.

---

### Test 3: Custom Price Presets, Separate Sale Lines & Simplified Cart Editor
* **Setup:** Continuing on the same cart from Test 2.
* **Steps & Expected Results:**
  1. [ ] Click Back (`←`) → click **`Used Bikes`** → click **`Refurbished Adult Bike`** → click the **\$175** preset button.
  2. [ ] Confirm the cart row saves at **\$175.00** (`Tax = Yes`) and automatically collapses with zero open inline editor rows.
  3. [ ] Click **`Refurbished Adult Bike`** a **second** time → type `225.50abc` into the custom dollar box (confirm letters `abc` are blocked so input reads `225.50`) and press **`Enter`**.
  4. [ ] Confirm Lightspeed creates a **second separate `Qty = 1` line** at **\$225.50** rather than merging onto the \$175.00 bike.
  5. [ ] Click the blue **`Used Bike - Refurbished Adult`** link in the cart to expand its inline editor:
     * Confirm **`Employee`** and **`Tax Class`** fields are hidden while `Price`, `Qty`, `Discount`, and `Note` remain visible.
     * Open the row's **`Discount`** dropdown: confirm options appear in logical order (`None / Clear All` → `Community Access - 25%` → `50%` → `75%` → `100%` → `Staff / Volunteer - 50%` → `10% off Promotion` → `Exact Amount - Tax Discount`) and **`Shop / Fleet Use - 100%`** is hidden (because no Fleet customer is attached).
     * Click the blue **`Used Bike - Refurbished Adult`** link again → confirm the row saves and collapses cleanly.
  6. [ ] **Community Referral Bike (\$50 Co-Pay):** Click **`Community Referral Bike`** → click **\$175** (or type `162.50` and press `Enter`) as the bike's original hang-tag price → confirm the cart row rings at **\$50.00** (`Tax = Yes`), collapses automatically, and records `Original Tag: $175.00 | Referral Subsidy: $125.00` inside the row's `Note`.

---

### Test 4: Walk-In ZIP Picker & Paid Checkout Unlock
* **Setup:** Continuing on the paid cart from Test 3 (`NO CUSTOMER SELECTED`).
* **Steps & Expected Results:**
  1. [ ] Click **`Customer / ZIP`** in the right sidebar.
  2. [ ] Confirm the picker displays:
     * Subheader hint reading *"For named customers or specific school fleets (e.g., Fleet - Adams School), use Search Customers below."*
     * **`South County`** (`93013` through `93117` in ascending numerical order), **`North County & Santa Ynez Valley`** (`93427` through `93463` ascending), **`Outside Santa Barbara County`** (`00000`), and **`Internal Shop & Program Bikes`** (**`Shop Floor Bike`**, **`Education Fleet`**, & **`CWA Trishaws`**).
  3. [ ] Click **`93101`** → confirm the panel returns to the 5-tile Home screen, the Customer bar shows **`WALK-IN ZIP 93101 ANONYMOUS ZIP`**, the right-sidebar button turns into a disabled green **`✓ ZIP 93101`** badge (hovering it shows *"ZIP 93101 attached to sale."*), **`Card`** and **`Other payments`** unlock, and **no** \$0 button appears above `Card`.
  4. [ ] Click **`Cancel Sale`** (and confirm) to clear the cart and customer.

---

### Test 5: Empty-Cart Regression & Native `Search Customers` Auto-Close
* **Setup:** Fresh empty cart (`NO CUSTOMER SELECTED`, \$0.00 Total).
* **Steps & Expected Results:**
  1. [ ] Click **`Customer / ZIP`** → click **`93103`** while the cart has **0 items**.
  2. [ ] Confirm the sidebar shows **`✓ ZIP 93103`** and **✓ Complete \$0 Sale →** does NOT appear** on the empty cart.
  3. [ ] Click **`Remove`** next to `WALK-IN ZIP 93103` on the Customer bar → confirm sidebar reverts to amber **`Customer / ZIP`** and `Card` re-locks.
  4. [ ] Click **`Customer / ZIP`** so the yellow picker pane stays open, then use Lightspeed's native **`Search Customers`** box below Warp-Speed to search and attach any existing customer (e.g., `Walk-In, ZIP 93105` or a test customer).
  5. [ ] Confirm the open `Customer / ZIP` picker **closes automatically** and the sidebar updates to **`✓ ZIP 93105`** or **`✓ Customer Set`**. Click **`Remove`** on the Customer bar.

---

### Test 6: Subsidized / Free Safety Gear \$0 Flow & Dimmed `Card` Protection
* **Setup:** Fresh empty cart (`NO CUSTOMER SELECTED`).
* **Steps & Expected Results:**
  1. [ ] Click **`New Parts`** → click **`Lights Front/Rear Pair`** (\$10.00), then click Back (`←`) → **`DIY Stand Time & Donations`** → click **`DIY Stand Time — 1 Hour`** (default `1 Hour` = \$10.00).
  2. [ ] Click **`Customer / ZIP`** → select **`93101`**.
  3. [ ] Click Lightspeed's **`Apply Discount`** button below the cart:
     * Confirm **`Shop / Fleet Use - 100%`** and **`Exact Amount - Tax Discount (SM)`** (if in SB) are hidden in the dropdown.
     * Select **`Community Access - 100%`** and click **`Apply Discount`**.
  4. [ ] Back on `register.php`, confirm:
     * `Total` and `Tax` both read **\$0.00** (with **Discounts -\$20.00**).
     * Green **✓ Complete \$0 Sale →** appears directly above **`Card`** in the right column.
     * **`Card`** is dimmed/locked—clicking **`Card`** blocks the click and displays toast *"Total is \$0.00 — click '✓ Complete \$0 Sale →' above Card."*—while **`Other payments`** remains unlocked.
  5. [ ] Click **`Cancel Sale`** to reset.

---

### Test 7: Internal Fleet Happy Path & Zero-Flash Background Discount
* **Setup:** Fresh empty cart (`NO CUSTOMER SELECTED`).
* **Steps & Expected Results:**
  1. [ ] Click **`Customer / ZIP`** → under **`Internal Shop & Program Bikes`**, click **`Education Fleet`** (or **`Shop Floor Bike`**).
  2. [ ] **Empty Fleet Cart Check:** Confirm the Customer bar reads **`FLEET - EDUCATION INTERNAL FLEET`**, the sidebar badge reads **`✓ Fleet: Education`**, **✓ Complete \$0 Sale →** is visible in a **disabled (dimmed)** state, and `Card` / `Other payments` are locked. Click the disabled **✓ Complete \$0 Sale →** button → confirm checkout is blocked and header toast prompts *"Add parts (and optional repair labor) to this Internal Fleet ticket first."*
  3. [ ] **Parts + Repair Labor Allowed Together:** Add **`Service & Repair Labor` → `20 Min` → `Acoustic Bike Labor`** (\$20.00) and **`New Parts` → `Tube 26x1.95-2.125 Schrader`** (\$5.98). Confirm **no** conflict alert appears and the right-sidebar button changes to enabled amber **Apply 100% Fleet (\$0)**.
  4. [ ] **Zero-Flash Background Apply:** Click **Apply 100% Fleet (\$0)**:
     * Confirm the button immediately reads **`Applying 100%…`** (`disabled`).
     * Confirm the browser **never flashes to the white `Apply Discount to all Sale Lines` screen**—`register.php` refreshes directly in-place with **Total \$0.00** (**Discounts -\$25.98**, **Tax \$0.00**).
     * Confirm the right-sidebar button swaps in-place to **enabled** green **✓ Complete \$0 Sale →** (with `Card` dimmed).
  5. *(Do NOT click `Cancel Sale` yet—continue directly into Test 8 with this cart!)*

---

### Test 8: Orphaned Fleet-Discount Auto-Clear (`Remove Fleet` → `93109`)
* **Setup:** Continuing directly from Test 7's \$0.00 `FLEET - EDUCATION` cart (\$25.98 in items discounted 100% via `Shop / Fleet Use - 100%`).
* **Steps & Expected Results:**
  1. [ ] Click **`Remove`** next to `FLEET - EDUCATION` on the Customer bar.
  2. [ ] Confirm Warp-Speed immediately locks payment / hides **✓ Complete \$0 Sale →**, clears `Shop / Fleet Use - 100%` (`None / Clear All`) in the background, and refreshes `register.php` with **full retail price restored** (**Total \$26.53** in SB = \$25.98 + \$0.55 tax, **Discounts \$0.00**).
  3. [ ] Click **`Customer / ZIP`** → select **`93109`** → confirm the cart stays at full paid retail price (**\$26.53**) with normal paid `Card` / `Other payments` unlocked and **no** \$0 giveaway button shown.
  4. [ ] Click **`Cancel Sale`** to reset.

---

### Test 9: Specific School Fleet Recognition via `Search Customers`
* **Setup:** Fresh empty cart *(requires at least one `Fleet - <School>` customer—or test by typing `Fleet - Education` in `Search Customers`)*.
* **Steps & Expected Results:**
  1. [ ] Type `Fleet -` into Lightspeed's **`Search Customers`** box below Warp-Speed and attach `Fleet - Education` (or `Fleet - Adams School` once created).
  2. [ ] Confirm the right-sidebar badge recognizes the `Fleet -` prefix (`✓ Fleet: Education` or `✓ Fleet: Adams School`) and activates the exact same Fleet workflow (disabled **✓ Complete \$0 Sale →** when empty → **Apply 100% Fleet (\$0)** once parts/labor are added).
  3. [ ] Click **`Cancel Sale`** to reset.

---

### Test 10: Mistake Guards (`Fleet + Donation` Conflict & Unpriced \$0 Item)
* **Setup:** Fresh empty cart (`NO CUSTOMER SELECTED`).
* **Steps & Expected Results:**
  1. [ ] **Guard A (Incompatible Item on Fleet Ticket):** Click **`Customer / ZIP`** → **`CWA Trishaws`** (`✓ Fleet: CWA Trishaws`). Add a \$5.98 tube (`New Parts`), then add **`DIY Stand Time & Donations` → Cash / Register Donation — \$5 Block** (or `DIY Stand Time`).
     * Confirm **Apply 100% Fleet (\$0)** disappears, a red **`⛔ Fleet Conflict`** alert box appears above locked `Card`, and both `Card` and `Other payments` stay locked.
     * Click the trash-can icon on the Donation row → confirm the red conflict alert clears and **Apply 100% Fleet (\$0)** returns immediately. Click **`Cancel Sale`**.
  2. [ ] **Guard B (Unpriced \$0 Custom-Price Item):** Click **`Customer / ZIP`** → **`93101`**. Type `210000008169` (`Used Bike - Refurbished Adult`) directly into Lightspeed's `Item` box and press `Enter`, then click **`Save`** with `Price` still at `0.00`.
     * Confirm a red **`⛔ Price Required`** alert box appears above locked `Card`, blocking both `Card` and `Other payments`.
     * Click `Used Bike - Refurbished Adult` in the cart, enter `150`, and click `Save` → confirm the red alert disappears and `Card` unlocks. Click **`Cancel Sale`**.

---

### Test 11: Santa Maria Regional ZIP Ordering & Tax-Discount Filtering
* **Setup:** *(Run **only** when Santa Maria is closed!)* Switch active shop in Lightspeed's left sidebar to **`Bici Centro Santa Maria -> Register 1`** (confirm empty cart).
* **Steps & Expected Results:**
  1. [ ] Click **`Customer / ZIP`** → confirm **`North County & Santa Ynez Valley`** (`93427`–`93463`) now renders as the **top row** (above `South County`). Click Back (`←`).
  2. [ ] Click **`Apply Discount`** → confirm **`Exact Amount - Tax Discount (SM)`** (`8.04%`) is visible while **`Exact Amount - Tax Discount (SB)`** (`8.47%`) is hidden. Click **`Cancel`** and switch back to your closed test shop.

---

### Test 12: Escape Hatches (`Esc` Key, Collapse `^`, `Safe Mode` & `Off`)
* **Setup:** Empty cart in `Full Mode`.
* **Steps & Expected Results:**
  1. [ ] **`Esc` Key Navigation:** Click **`Used Parts`** → click **`Small / Bin Hardware`** (Price Prompt opens) → press **`Esc`** (returns to `Used Parts` submenu) → press **`Esc`** again (returns to 5-tile Home). Open **`Used Parts`**, click inside Lightspeed's `Search Customers` input box, and press **`Esc`** → confirm the `Used Parts` submenu stays open while typing in a native Lightspeed input. Click Back (`←`).
  2. [ ] **1-Click Collapse Bar (`^`):** Click the dark **chevron (`^`)** in the top-right corner of Warp-Speed → confirm Warp-Speed collapses into a single thin top bar, native `Misc.` / `Labor` / `Stand Time` reappear, the right-sidebar `Customer / ZIP` stack hides, and native `Card` unlocks. Click anywhere on the collapsed Warp-Speed bar to expand back to Full Mode.
  3. [ ] **Toolbar `Safe Mode`:** Click the pinned **MOVE Warp-Speed** icon in Chrome or Firefox's browser toolbar → select **`Safe Mode`**. Confirm `register.php` reloads automatically with:
     * Yellow **`SAFE MODE`** pill and amber **`Customer / ZIP`** button in the Warp-Speed header bar.
     * Stock right sidebar untouched (no injected buttons or payment locks).
     * Click header **`Customer / ZIP`** → **`93101`** → confirm `WALK-IN ZIP 93101` attaches cleanly and header button updates to green **`✓ ZIP 93101`**. Click `Remove` on the Customer bar.
  4. [ ] **Toolbar `Off` → Restore `Full Mode`:** Click the browser toolbar icon → select **`Off`** → confirm 100% stock Lightspeed `register.php` with zero Warp-Speed DOM elements. Click the browser toolbar icon → select **`Full Mode`** → confirm clean return to Full Mode.

---

### Test 13 *(Optional)*: End-to-End \$0 Sale Completion (`Finish Sale`)
> **Note:** Clicking `Finish Sale` creates a real \$0.00 completed sale receipt in Lightspeed (though \$0.00 net revenue/tax has zero dollar impact on QuickBooks). Skip this test if you want zero test receipts in `Reports -> Totals`.

* **Steps & Expected Results:**
  1. [ ] In `Full Mode` on a closed shop register, click **`Customer / ZIP`** → **`Education Fleet`**, add **`Tube 26x1.95-2.125 Schrader`** (\$5.98), and click **Apply 100% Fleet (\$0)**.
  2. [ ] Once green **✓ Complete \$0 Sale →** appears above dimmed `Card`, click **✓ Complete \$0 Sale →**.
  3. [ ] Confirm Lightspeed navigates to the Payment screen (**Total \$0.00 / Balance \$0.00**), automatically clicks **`Finish Sale`** within 1 second, and lands on the completed receipt screen showing `Fleet - Education`, the \$5.98 tube discounted 100% via `Shop / Fleet Use - 100%`, and **\$0.00 Total**.
