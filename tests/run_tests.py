#!/usr/bin/env python3
"""
Cross-Platform Validation, Unit Test, and Headless Chrome Runner (`tests/run_tests.py`)

Runs identically on Windows (`py -3 tests\\run_tests.py`), macOS (`./tests/run_tests.sh`), and Linux:
  1. Static repository & cross-file validation (`validate_repo.py`).
  2. CLI unit tests (`unit_tests.js`) + 5-module load verification via Node.js (`node`) or macOS JavaScriptCore (`jsc`).
  3. 15 headless Chrome DOM integration scenarios (`register_harness.html` & `popup_harness.html`).
"""

from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TESTS_DIR.parent


def fail(msg: str) -> None:
    print(f"[FAIL] {msg}", file=sys.stderr)
    sys.exit(1)


def find_js_engine() -> tuple[str, str] | None:
    node_bin = shutil.which("node")
    if node_bin:
        return ("node", node_bin)
    mac_jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
    if mac_jsc.is_file() and os.access(mac_jsc, os.X_OK):
        return ("jsc", str(mac_jsc))
    jsc_bin = shutil.which("jsc")
    if jsc_bin:
        return ("jsc", jsc_bin)
    return None


def find_chrome_binary() -> str | None:
    env_override = os.environ.get("CHROME_BIN")
    if env_override and Path(env_override).exists():
        return env_override

    for cmd in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        found = shutil.which(cmd)
        if found:
            return found

    candidates = [
        Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        Path(os.environ.get("PROGRAMFILES", r"C:\Program Files")) / "Google/Chrome/Application/chrome.exe",
        Path(os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)")) / "Google/Chrome/Application/chrome.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/Application/chrome.exe",
    ]
    for candidate in candidates:
        if str(candidate) and candidate.is_file():
            return str(candidate)
    return None


def run_unit_and_syntax_checks() -> None:
    engine = find_js_engine()
    if not engine:
        print("[SKIP] Neither node nor jsc found on PATH; skipping CLI JS unit runner.")
        return

    kind, binary = engine
    print(f"\n=== 2. JavaScript Syntax & Pure Unit Tests ({kind}) ===")

    stub = (
        "globalThis.window = globalThis; "
        "globalThis.document = { getElementById: () => ({}), querySelectorAll: () => [], addEventListener: () => {} }; "
        "globalThis.MutationObserver = function() { this.observe = function(){}; }; "
    )

    if kind == "jsc":
        res_unit = subprocess.run(
            [binary, str(REPO_ROOT / "config.js"), str(REPO_ROOT / "core.js"), str(TESTS_DIR / "unit_tests.js")],
            capture_output=True,
            text=True,
        )
        if res_unit.returncode != 0:
            fail(f"unit_tests.js failed:\n{res_unit.stdout}{res_unit.stderr}")
        print(res_unit.stdout.strip())

        res_load = subprocess.run(
            [
                binary,
                "-e",
                stub,
                str(REPO_ROOT / "config.js"),
                str(REPO_ROOT / "core.js"),
                str(REPO_ROOT / "lightspeed-adapter.js"),
                str(REPO_ROOT / "content.js"),
                str(REPO_ROOT / "popup.js"),
            ],
            capture_output=True,
            text=True,
        )
        if res_load.returncode != 0:
            fail(f"JS module load check failed:\n{res_load.stdout}{res_load.stderr}")
    else:
        node_unit_script = (
            f"require({json.dumps(str(REPO_ROOT / 'config.js'))});"
            f"require({json.dumps(str(REPO_ROOT / 'core.js'))});"
            f"require({json.dumps(str(TESTS_DIR / 'unit_tests.js'))});"
        )
        res_unit = subprocess.run([binary, "-e", node_unit_script], capture_output=True, text=True)
        if res_unit.returncode != 0:
            fail(f"unit_tests.js failed:\n{res_unit.stdout}{res_unit.stderr}")
        print(res_unit.stdout.strip())

        node_load_script = (
            stub
            + f"require({json.dumps(str(REPO_ROOT / 'config.js'))});"
            + f"require({json.dumps(str(REPO_ROOT / 'core.js'))});"
            + f"require({json.dumps(str(REPO_ROOT / 'lightspeed-adapter.js'))});"
            + f"require({json.dumps(str(REPO_ROOT / 'content.js'))});"
            + f"require({json.dumps(str(REPO_ROOT / 'popup.js'))});"
        )
        res_load = subprocess.run([binary, "-e", node_load_script], capture_output=True, text=True)
        if res_load.returncode != 0:
            fail(f"JS module load check failed:\n{res_load.stdout}{res_load.stderr}")

    print("[OK] All 5 extension JS modules parsed and initialized cleanly.")

    fx_bridge_check = (
        "const calls = []; "
        "let contentFetchCount = 0; "
        "let winFetchCount = 0; "
        "let changedListener = null; "
        "const memSession = {}; "
        "globalThis.sessionStorage = { getItem: (k) => memSession[k] || null, setItem: (k, v) => { memSession[k] = String(v); }, removeItem: (k) => { delete memSession[k]; } }; "
        "globalThis.DOMParser = function() { this.parseFromString = () => ({ getElementById: () => null }); }; "
        "globalThis.location = { pathname: '/register.php', href: '', replace: () => {} }; "
        "globalThis.window = globalThis; "
        "globalThis.window.fetch = () => { winFetchCount++; return Promise.resolve({ ok: true, text: () => Promise.resolve('') }); }; "
        "globalThis.content = { fetch: () => { contentFetchCount++; return Promise.resolve({ ok: false }); } }; "
        "globalThis.window.wrappedJSObject = { merchantos: { register: { addMultipleUserItems: (id, qty) => calls.push(id + ':' + qty) } } }; "
        "globalThis.document = { getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} }; "
        "globalThis.browser = { storage: { local: { get: () => Promise.resolve({ bici_operating_mode: 'safe' }) }, onChanged: { addListener: (fn) => { changedListener = fn; } } } }; "
    )
    fx_assertions = (
        "const { Adapter } = globalThis.BiciWarpSpeed; "
        "if (!Adapter.addSkuToRegister('210000008163', 3, false)) throw new Error('Firefox wrappedJSObject addSkuToRegister returned false'); "
        "if (calls.length !== 1 || calls[0] !== '7856:3') throw new Error('Expected wrappedJSObject call 7856:3, got ' + JSON.stringify(calls)); "
        "let resolvedMode = null; "
        "Adapter.readOperatingMode((m) => { resolvedMode = m; }); "
        "let changedMode = null; "
        "Adapter.onOperatingModeChanged((m) => { changedMode = m; }); "
        "if (typeof changedListener !== 'function') throw new Error('browser.storage.onChanged listener not registered'); "
        "changedListener({ bici_operating_mode: { newValue: 'off' } }, 'local'); "
        "if (changedMode !== 'off') throw new Error('Expected changedMode off, got ' + changedMode); "
        "Adapter.applyFleetDiscountInBackground().then(() => { "
        "  if (resolvedMode !== 'safe') { print('[FX_ERR] Expected browser.storage.local mode safe, got ' + resolvedMode); } "
        "  else if (contentFetchCount < 1 || winFetchCount !== 0) { print('[FX_ERR] Expected Firefox content.fetch preference: ' + contentFetchCount + '/' + winFetchCount); } "
        "  else { print('[FX_OK]'); } "
        "});"
    )
    if kind == "jsc":
        res_fx = subprocess.run(
            [
                binary,
                "-e",
                "globalThis.print = globalThis.print || console.log; " + fx_bridge_check,
                str(REPO_ROOT / "config.js"),
                str(REPO_ROOT / "core.js"),
                str(REPO_ROOT / "lightspeed-adapter.js"),
                "-e",
                fx_assertions,
            ],
            capture_output=True,
            text=True,
        )
    else:
        node_fx_script = (
            "globalThis.print = console.log; "
            + fx_bridge_check
            + f"require({json.dumps(str(REPO_ROOT / 'config.js'))});"
            + f"require({json.dumps(str(REPO_ROOT / 'core.js'))});"
            + f"require({json.dumps(str(REPO_ROOT / 'lightspeed-adapter.js'))});"
            + fx_assertions
        )
        res_fx = subprocess.run([binary, "-e", node_fx_script], capture_output=True, text=True)
    if res_fx.returncode != 0 or "[FX_OK]" not in res_fx.stdout or "[FX_ERR]" in res_fx.stdout:
        fail(f"Firefox WebExtensions adapter unit check failed:\n{res_fx.stdout}{res_fx.stderr}")
    print("[OK] Firefox MV3 adapter bridges (wrappedJSObject, content.fetch, browser.storage) verified.")


def verify_scenario_telemetry(mode: str, data: dict) -> None:
    def check(cond: bool, msg: str) -> None:
        if not cond:
            fail(f"({mode}) {msg} | telemetry={json.dumps(data)}")

    if mode == "e2e":
        check(
            data["topMountOrderValid"] is True,
            "Warp-Speed panel mounted at top above Customer Selector and Item Search with zero horizontal banner",
        )
        check(data["sidebarZipCheck"]["btnText"] == "Customer / ZIP", "Customer / ZIP label")
        check(data["sidebarZipCheck"]["isDirectlyAboveCard"] is True, "Customer / ZIP above Card")
        check(data["sidebarZipCheck"]["cardLockedInitially"] is True, "Card locked initially")
        check(
            data["sidebarZipCheck"]["safeHeaderControlsHiddenInFullMode"] is True,
            "Safe Mode header pill and header Customer / ZIP button hidden in Full Mode",
        )
        check(len(data["homeTiles"]) == 5, "5 top-level category tiles rendered")
        check(data["cardClicksBlocked"] == 0 and data["otherPayBlocked"] == 0, "Locked payment clicks blocked")
        check(
            data["customTooltipCheck"]["visibleOnHover"] is True
            and data["customTooltipCheck"]["text"] == "Click 'Customer / ZIP' (or Search Customers) to enable payment."
            and data["customTooltipCheck"]["hasNoNativeTitle"] is True,
            "Lightspeed-styled dark popover tooltip rendered on locked Card hover",
        )
        check(data["zipBtnShookOnBlockedClick"] is True, "Customer / ZIP shook with red focus ring on blocked payment click")
        check(data["toastVisibleAfterBlockedPay"] is True, "Toast displayed on blocked payment")
        check(data["toastSurvivedRender"] is True, "Toast survived tile navigation renderPanel()")
        check(data["usedBikesSubmenuTitle"] == "Used Bikes", "Used Bikes title unified")
        check(data["sanitizedPriceVal"] == "48.50", "Price input sanitized")
        check(len(data["savedLines"]) == 6, "6 custom-price lines saved (including Referral Bike, Used Accessories & Misc, and Unlisted New Part)")
        check(
            all(x["employeeHidden"] and x["employeeValue"] == "1" for x in data["savedLines"]),
            "Employee hidden & value preserved",
        )
        check(data["referralBelowFloorBlocked"] is True, "Referral bike rejects tag value below $50 floor")
        check(
            data["usedMiscPresetCount"] == 0 and data["unlistedPresetCount"] == 0,
            "Streamlined Option A renders 0 preset buttons on Used Accessories & Misc and Unlisted New Part",
        )
        check(
            data["usedMiscPromptHeading"] == "Used Parts: Accessories & Misc — Enter Price & Optional Description"
            and data["unlistedPromptHeading"] == "New Parts: Unlisted / No-Barcode Item — Enter Item Description & Price",
            "Price Prompt headers prefix category title so Used/New context stays clear without redundant button prefixes",
        )
        check(
            data["unlistedBtnHasFallbackStyle"] is True and data["unlistedMissingNoteBlocked"] is True,
            "Unlisted New Part renders fallback badge style and blocks submission when required description is missing",
        )
        check(
            data["rowPrices"]
            == {
                "77701": "$35.00",
                "77702": "$48.50",
                "77703": "$175.00",
                "77704": "$50.00",
                "77705": "$28.00",
                "77707": "$19.99",
            },
            "Exact custom, $50 referral co-pay, Used Accessories & Misc, and Unlisted New Part prices saved",
        )
        check(
            data["savedLines"][3]["savedNote"] == "Original Tag: $162.50 | Referral Subsidy: $112.50"
            and data["savedLines"][4]["savedNote"] == "Ortlieb pannier"
            and data["savedLines"][5]["savedNote"] == "Bell youth helmet",
            "Referral subsidy note, optional Used Accessories note, and required Unlisted New Part description saved",
        )
        check(
            data["zipGateOpened"] and data["zipGateClosedAfterPick"] and data["selectZipDisabledAfterPick"],
            "Customer / ZIP lifecycle",
        )
        check(data["zipGateHasNoManualInput"] is True, "Manual ZIP trap input removed")
        check(
            data["fleetButtonsRenderedInPicker"] == ["shopFloor", "education", "cwa"],
            "Internal Shop & Program Fleet buttons rendered inside Customer / ZIP picker",
        )
        check(data["returnedToHomePaneOnZipPick"] is True, "Returned to top-level Home pane on ZIP pick")
        check(data["heightTransitionCount"] >= 1, "Animated #bici-qt-body height when pane heights differ")
        check(data["selectZipLabelAfterPick"] == "✓ ZIP 93101", "Sidebar button displays ✓ ZIP 93101 once attached")
        check(
            data["sharedZipEditButtonsHidden"] is True,
            "Edit, Note, and Ship buttons hidden/disabled on shared Walk-In ZIP while Remove stays active",
        )
        check(
            data["attachedZipTooltipText"] == "ZIP 93101 attached to sale.",
            "Disabled ✓ ZIP 93101 wrapper renders dark hover tooltip",
        )
        check(data["cardClicksAllowed"] == 1 and data["paymentClicksAllowed"] == 1, "Payments unlocked after ZIP")
        check(data["editRowOpenCountAfterAll"] == 0, "Zero edit rows left open")
    elif mode == "zero_gate":
        check(data["fleetAttachedLabel"] == "✓ Fleet: Education", "Education Fleet attached via Customer / ZIP")
        check(
            data["sharedFleetEditButtonsHidden"] is True,
            "Edit, Note, and Ship buttons hidden/disabled on shared Internal Fleet while Remove stays active",
        )
        check(data["emptyFleetCardLocked"] is True, "Empty Internal Fleet ticket keeps Card locked")
        check(
            data["emptyFleetFinishBtnDisabled"] is True and data["disabledFleetFinishBlockedWithToast"] is True,
            "Empty Internal Fleet ticket renders Complete $0 Sale button DISABLED (even with non-item header row in tbody)",
        )
        check(
            data["fleetLaborAndPartsNoConflict"] is True,
            "Repair Labor + Parts allowed together on Internal Fleet ticket without conflict",
        )
        check(
            data["finishBtnMountedInRightSidebar"] is True
            and data["fleetZeroFinishLabel"] == "✓ Complete $0 Sale →",
            "Complete $0 Sale button rendered enabled inside rightmost payment column once items are zeroed",
        )
        check(
            data["fleetZeroCardDimmed"] is True
            and data["fleetZeroOtherPayUnlocked"] is True
            and data["fleetZeroCardClicksAllowed"] == 0,
            "Card is dimmed & blocked on $0.00 balance while Other payments stays unlocked",
        )
        check(data["fleetZeroPaymentAllowed"] == 1, "Fleet $0 checkout allowed via right-sidebar Complete $0 Sale")
        check(
            data["emptyWalkInZipActionSlotHidden"] is True,
            "Empty Walk-In ZIP cart keeps Complete $0 Sale hidden despite non-item header row in tbody",
        )
        check(
            data["customerZeroBtnShownInSidebar"] is True,
            "100%-discounted retail safety gear with Walk-In ZIP shows right-sidebar Complete $0 Sale button and dims Card",
        )
        check(data["customerZeroExpiringTokenValid"] is True, "Expiring JSON token written for $0 finish")
    elif mode == "native_cust":
        check(data["zipGateOpened"] and data["zipGateAutoClosed"], "Native customer attach auto-closed Customer / ZIP pane")
        check(data["selectZipDisabled"] is True and data["cardLocked"] is False, "Customer / ZIP disabled & Card unlocked")
        check(data["selectZipLabelAfterNative"] == "✓ Customer Set", "Sidebar button displays ✓ Customer Set for named customer")
        check(
            data["namedCustomerEditButtonsVisible"] is True,
            "Edit, Note, Ship, and Remove remain visible and enabled for named customers",
        )
    elif mode == "location_sm":
        check(data["firstZipInSantaMaria"] == "93427", "Santa Maria sorts North County group first (starting with ascending 93427)")
        check(
            data["sbDiscountHiddenInSM"] is True
            and data["smDiscountVisibleInSM"] is True
            and data["fleetDiscountHiddenWithoutFleetCust"] is True,
            "Location-specific tax discounts and Shop / Fleet Use - 100% hidden + disabled when not applicable",
        )
        check(
            data["sortedDiscountValues"] == ["0", "23", "16", "22", "15", "4", "10", "13", "20", "19"]
            and data["nonDiscountSelectPreserved"] is True
            and data["preselectedDiscountPreservedAfterSort"] is True,
            "Discount dropdown options sorted logically (preserving selected value) without touching non-discount selects",
        )
    elif mode == "fleet_discount_loop":
        check(
            data["fleetDiscountVisibleWhenFleetAttached"] is True,
            "Shop / Fleet Use - 100% visible & enabled in native select once Internal Fleet customer is attached",
        )
        check(
            data["sidebarFleetZeroBtnShown"] is True and data["cardLockedWhileUnzeroed"] is True,
            "Right-sidebar Apply 100% Fleet ($0) button & Card lock when Education Fleet + $5.98 part",
        )
        check(
            data["applyingLabelShownImmediately"] is True
            and data["skippedDiscountPageNavigation"] is True
            and data["backgroundXhrSubmitted"] is True,
            "Applies Discount ID 19 via background fetch POST and replaces register.php without flashing Apply Discount screen",
        )
        check(data["subtotalStayedNonZero"] is True, "Subtotal remained $5.98 while Total dropped to $0.00")
        check(
            data["greenCompleteBtnSwappedInPlace"] is True and data["otherPayUnlockedAfterDiscount"] is True,
            "Swapped in-place to green Complete $0 Sale button in right sidebar after 100% discount",
        )
        check(
            data["orphanedFleetDiscountAutoCleared"] is True
            and data["walkIn93109RestoredToPaidCheckout"] is True,
            "Removing Education Fleet and attaching 93109 auto-clears Fleet discount (ID 0), restores $5.98 paid Total, and hides Complete $0 Sale",
        )
    elif mode == "mixed_cart_and_collapse":
        check(
            data["standTimeHiddenExpanded"] is True and data["customGiftBtnVisibleExpanded"] is True,
            "Only Stand Time hidden, custom Gift Cert preserved",
        )
        check(
            data["mixedCartBannerHidden"] is True and data["mixedCartPaymentStillLockedWithoutZip"] is True,
            "Paid cart without Customer / ZIP hides $0 banner and locks payment",
        )
        check(data["collapsedPersistedToSession"] is True, "Collapsed mode persisted to sessionStorage")
        check(
            data["standTimeRestoredCollapsed"]
            and data["miscRestoredCollapsed"]
            and data["selectZipHiddenCollapsed"]
            and data["cardUnlockedCollapsed"],
            "Collapsed escape-hatch restores native controls",
        )
    elif mode == "shared_wrapper_and_escape":
        check(data["escapedCustomerPaneToHome"] is True, "Escape navigates Customer / ZIP -> Home")
        check(data["zeroPriceShowsError"] is True, "$0 price shows inline error")
        check(data["escapedPromptToSubmenu"] is True, "Escape navigates Prompt -> Submenu")
        check(
            data["nativeInputEscapePreservedSubmenu"] is True,
            "Escape inside native Lightspeed input does NOT close open Submenu",
        )
        check(data["escapedSubmenuToHome"] is True, "Escape navigates Submenu -> Home")
        check(
            data["sharedBoxStayedVisible"] and data["sharedPriceStayedVisible"] and data["sharedEmpHidden"],
            "Shared wrapper kept Price visible while hiding Employee",
        )
        check(data["descLinkCollapsedRow"] is True, "Clicking description link collapsed row")
        check(
            data["expandedTitleHasTooltip"] is True
            and data["expandedTitleBlockedItemDetailsNav"] is True
            and data["expandedTitleCollapsedNestedRow"] is True,
            "Clicking expanded item title inside nested edit_row table blocks Item Details navigation and collapses row",
        )
    elif mode == "fleet_and_unpriced_guards":
        check(data["cwaFleetSidebarLabel"] == "✓ Fleet: CWA Trishaws", "CWA Trishaws Fleet attached via Customer / ZIP")
        check(data["fleetDonationConflict"] is True, "Fleet ticket + Cash Donation triggers conflict & hides 100% discount")
        check(
            data["schoolFleetRecognized"] is True,
            "Native Search Customers 'Fleet - Adams School' recognized as Internal Fleet with Repair Labor allowed",
        )
        check(data["unpricedBikeBlocked"] is True, "Unpriced $0 Used Bike locks payment even with customer attached")
        check(
            data["discounted100PercentBikeAllowed"] is True,
            "$150 Used Bike discounted 100% to $0 shows 1-click Complete $0 Sale and unlocks cleanly",
        )
        check(data["ajaxFormsActionHealed"] is True, "Heals Lightspeed Delete All action=/ajax_forms.php bug back to /register.php")
    elif mode == "safe_mode_standard":
        check(
            data["safeModeTopMounted"] is True
            and data["safeModePillVisible"] is True
            and data["headerZipVisible"] is True
            and data["headerZipInitialLabel"] == "Customer / ZIP",
            "Safe Mode top-mounts above Customer Selector and shows SAFE MODE pill + header Customer / ZIP button",
        )
        check(
            data["noSidebarZipInjected"] is True
            and data["cardUnlockedInSafeMode"] is True
            and data["legacyButtonsUntouched"] is True,
            "Safe Mode skips sidebar injection, payment locks, and legacy button hiding",
        )
        check(
            len(data["addMultipleCalls"]) == 1 and data["addMultipleCalls"][0]["qty"] == "3",
            "Safe Mode still adds timed labor blocks via addMultipleUserItems",
        )
        check(
            data["noWarpSpeedPricePromptOpened"] is True
            and data["nativeEditRowLeftUntouched"] is True
            and data["safeModeBlockedCustomerOverwrite"] is True
            and data["cardClicksAllowed"] == 1,
            "Safe Mode hands custom-price items to native Lightspeed edit_row and refuses to overwrite an already-attached customer",
        )
    elif mode == "safe_mode_broken_dom":
        check(data["mountedViaFallback"] is True, "Safe Mode mounts 5 tiles via body/main fallback when #add_search_item_text is missing")
        check(
            [c["itemId"] for c in data["addMultipleCalls"]] == ["7856", "7862"],
            "Safe Mode adds both fixed and prompt-price SKUs via addMultipleUserItems fallback when search input is missing",
        )
        check(
            data["zipGridOpenedInBrokenDom"] is True
            and data["navigatedUrls"]
            == [
                "register.php?form_name=select_customer&customer_id=8828",
                "register.php?form_name=select_customer&customer_id=8850",
            ],
            "Safe Mode navigates to direct select_customer URLs for both Walk-In 93101 (8828) and Education Fleet (8850)",
        )
    elif mode == "off_mode":
        check(
            data["noPanelMounted"] is True
            and data["noSidebarZipMounted"] is True
            and data["cardUnlockedWhenOff"] is True
            and data["miscVisibleWhenOff"] is True
            and data["cardClicksAllowed"] == 1,
            "Off Mode leaves stock Lightspeed Register 100% untouched",
        )
        check(
            data["reloadCount"] == 1,
            "Off Mode listens for toolbar popup mode switch to reload tab",
        )
    elif mode == "popup_mode_switch":
        check(
            data["cardCount"] == 3
            and data["badgeText"] == "MOVE Warp-Speed v1.3"
            and data["initialSelected"] == "full",
            "Toolbar popup renders all 3 modes with Full Mode selected by default",
        )
        check(
            data["selectedAfterSafeClick"] == "safe"
            and data["statusVisibleAfterSafe"] is True
            and "Safe Mode" in data["statusTextAfterSafe"],
            "Toolbar popup switches to Safe Mode and displays reload confirmation",
        )
        check(
            data["selectedAfterOffClick"] == "off"
            and data["persistedValue"] == "off"
            and data["storageSetCount"] == 2,
            "Toolbar popup persists Off Mode to chrome.storage.local",
        )
    elif mode == "payment_ttl_expired":
        check(data["finishSaleClicks"] == 0, "Expired sessionStorage token MUST NOT auto-click Finish Sale")
    elif mode == "payment_nonzero_blocked":
        check(data["finishSaleClicks"] == 0, "Non-zero $200 payment screen MUST NOT auto-click Finish Sale")
    elif mode == "payment_zero_allowed":
        check(
            data["finishSaleClicks"] == 1,
            "Fresh token on $0.00 Total (with $5.98 Subtotal) clicks Finish Sale once",
        )


def run_chrome_scenarios() -> None:
    chrome_bin = find_chrome_binary()
    if not chrome_bin:
        print("[SKIP] Chrome/Chromium binary not found; skipping headless DOM integration scenarios.")
        return

    print("\n=== 3. Headless Chrome Runtime DOM Integration Suite (15 Scenarios) ===")
    harness_uri = (TESTS_DIR / "register_harness.html").as_uri()
    popup_harness_uri = (TESTS_DIR / "popup_harness.html").as_uri()
    scenarios = [
        ("e2e", f"{harness_uri}?test=e2e"),
        ("zero_gate", f"{harness_uri}?test=zero_gate"),
        ("native_cust", f"{harness_uri}?test=native_cust"),
        ("location_sm", f"{harness_uri}?test=location_sm"),
        ("fleet_discount_loop", f"{harness_uri}?test=fleet_discount_loop"),
        ("mixed_cart_and_collapse", f"{harness_uri}?test=mixed_cart_and_collapse"),
        ("shared_wrapper_and_escape", f"{harness_uri}?test=shared_wrapper_and_escape"),
        ("fleet_and_unpriced_guards", f"{harness_uri}?test=fleet_and_unpriced_guards"),
        ("safe_mode_standard", f"{harness_uri}?test=safe_mode_standard"),
        ("safe_mode_broken_dom", f"{harness_uri}?test=safe_mode_broken_dom"),
        ("off_mode", f"{harness_uri}?test=off_mode"),
        ("popup_mode_switch", popup_harness_uri),
        ("payment_ttl_expired", f"{harness_uri}?test=payment_ttl_expired"),
        ("payment_nonzero_blocked", f"{harness_uri}?test=payment_nonzero_blocked"),
        ("payment_zero_allowed", f"{harness_uri}?test=payment_zero_allowed"),
    ]

    linux_ci_flags = (
        ["--no-sandbox", "--disable-dev-shm-usage"]
        if sys.platform.startswith("linux") and os.environ.get("CI")
        else []
    )

    with tempfile.TemporaryDirectory(prefix="bici_chrome_test_") as tmp_profile:
        for mode, url in scenarios:
            res = subprocess.run(
                [
                    chrome_bin,
                    "--headless",
                    "--disable-gpu",
                    *linux_ci_flags,
                    f"--user-data-dir={tmp_profile}",
                    "--virtual-time-budget=3500",
                    "--dump-dom",
                    url,
                ],
                capture_output=True,
                text=True,
            )
            m = re.search(r'<pre id="test-result"[^>]*>(.*?)</pre>', res.stdout, re.DOTALL)
            if not m or not m.group(1).strip():
                fail(f"No #test-result JSON emitted for mode={mode}")
            data = json.loads(html.unescape(m.group(1)))
            verify_scenario_telemetry(mode, data)
            print(f"[OK] Scenario {mode} passed.")

    print("[PASS] All 15 headless Chrome runtime integration scenarios passed.")


def main() -> None:
    print("=== 1. Static Repository & Cross-File Validation ===")
    res_val = subprocess.run([sys.executable, str(TESTS_DIR / "validate_repo.py")], text=True)
    if res_val.returncode != 0:
        sys.exit(res_val.returncode)

    run_unit_and_syntax_checks()
    run_chrome_scenarios()


if __name__ == "__main__":
    main()
