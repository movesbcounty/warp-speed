#!/usr/bin/env bash
# Automated Validation, Unit Test, and Headless Chrome Integration Suite (`tests/run_tests.sh`)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
JSC="/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"
CHROME="${CHROME_BIN:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
HARNESS_URL="file://${SCRIPT_DIR}/register_harness.html"

echo "=== 1. Static Repository & Cross-File Validation ==="
python3 "${SCRIPT_DIR}/validate_repo.py"

if [[ -x "${JSC}" ]]; then
  echo ""
  echo "=== 2. JavaScript Syntax & Pure Unit Tests (jsc) ==="
  "${JSC}" "${REPO_ROOT}/config.js" "${REPO_ROOT}/core.js" "${SCRIPT_DIR}/unit_tests.js"
  # Syntax-parse DOM modules by checking they compile cleanly without SyntaxError
  python3 - "${JSC}" "${REPO_ROOT}" <<'PY'
import subprocess, sys
jsc, root = sys.argv[1], sys.argv[2]
stub = (
    "globalThis.window = globalThis; "
    "globalThis.document = { getElementById: () => ({}), querySelectorAll: () => [], addEventListener: () => {} }; "
    "globalThis.MutationObserver = function() { this.observe = function(){}; }; "
)
res = subprocess.run(
    [jsc, "-e", stub, f"{root}/config.js", f"{root}/core.js", f"{root}/lightspeed-adapter.js", f"{root}/content.js"],
    capture_output=True,
    text=True,
)
if res.returncode != 0:
    print("[FAIL] JS module load check failed:\n" + res.stdout + res.stderr, file=sys.stderr)
    sys.exit(1)
print("[OK] All 4 extension JS modules parsed and initialized cleanly in jsc.")
PY
fi

if [[ -x "${CHROME}" ]]; then
  echo ""
  echo "=== 3. Headless Chrome Runtime DOM Integration Suite (10 Scenarios) ==="
  TMP_PROFILE="$(mktemp -d /tmp/bici_chrome_test.XXXXXX)"
  trap 'rm -rf "${TMP_PROFILE}"' EXIT

  run_mode() {
    local mode="$1"
    "${CHROME}" --headless --disable-gpu --user-data-dir="${TMP_PROFILE}" --virtual-time-budget=3500 --dump-dom "${HARNESS_URL}?test=${mode}" 2>/dev/null \
      | python3 -c '
import html, json, re, sys
mode = sys.argv[1]
raw = sys.stdin.read()
m = re.search(r"<pre id=\"test-result\"[^>]*>(.*?)</pre>", raw, re.DOTALL)
if not m or not m.group(1).strip():
    print(f"[FAIL] No #test-result JSON emitted for mode={mode}", file=sys.stderr)
    sys.exit(1)
data = json.loads(html.unescape(m.group(1)))

def check(cond, msg):
    if not cond:
        print(f"[FAIL] ({mode}) {msg} | telemetry={json.dumps(data)}", file=sys.stderr)
        sys.exit(1)

if mode == "e2e":
    check(data["sidebarZipCheck"]["btnText"] == "Select ZIP", "Select ZIP label")
    check(data["sidebarZipCheck"]["isDirectlyAboveCard"] is True, "Select ZIP above Card")
    check(data["sidebarZipCheck"]["cardLockedInitially"] is True, "Card locked initially")
    check(data["cardClicksBlocked"] == 0 and data["otherPayBlocked"] == 0, "Locked payment clicks blocked")
    check(data["toastVisibleAfterBlockedPay"] is True, "Toast displayed on blocked payment")
    check(data["toastSurvivedRender"] is True, "Toast survived tile navigation renderPanel()")
    check(data["usedBikesSubmenuTitle"] == "Used Bikes", "Used Bikes title unified")
    check(data["sanitizedPriceVal"] == "48.50", "Price input sanitized")
    check(len(data["savedLines"]) == 3, "3 custom-price lines saved")
    check(all(x["employeeHidden"] and x["employeeValue"] == "1" for x in data["savedLines"]), "Employee hidden & value preserved")
    check(data["rowPrices"] == {"77701": "$35.00", "77702": "$48.50", "77703": "$175.00"}, "Exact custom prices saved")
    check(data["zipGateOpened"] and data["zipGateClosedAfterPick"] and data["selectZipDisabledAfterPick"], "Select ZIP lifecycle")
    check(data["cardClicksAllowed"] == 1 and data["paymentClicksAllowed"] == 1, "Payments unlocked after ZIP")
    check(data["editRowOpenCountAfterAll"] == 0, "Zero edit rows left open")
elif mode == "zero_gate":
    check(data["benchOnlyCardLocked"] is False and data["benchOnlyFinishDisabled"] is False, "Fleet $0 unlocked without ZIP")
    check(data["benchOnlyPaymentAllowed"] == 1, "Fleet $0 checkout allowed")
    check(data["safetyFinishDisabledBeforeZip"] is True, "Safety $0 locked before ZIP")
    check(data["safetyFinishDisabledAfterZip"] is False, "Safety $0 unlocked after ZIP")
    check(data["safetyExpiringTokenValid"] is True, "Expiring JSON token written for $0 finish")
elif mode == "native_cust":
    check(data["zipGateOpened"] and data["zipGateAutoClosed"], "Native customer attach auto-closed ZIP pane")
    check(data["selectZipDisabled"] is True and data["cardLocked"] is False, "Select ZIP disabled & Card unlocked")
elif mode == "location_sm":
    check(data["firstZipInSantaMaria"] == "93454", "Santa Maria sorts 93454 first")
    check(data["sbDiscountHiddenInSM"] is True and data["smDiscountVisibleInSM"] is True, "Location-specific tax discounts filtered")
elif mode == "fleet_discount_loop":
    check(data["amberBannerShown"] is True and data["cardLockedWhileUnzeroed"] is True, "Amber banner & lock when Fleet + $5.98 part")
    check(data["fleetDiscountTokenSet"] is True, "Expiring fleet discount token set")
    check(data["autoSelectedDiscountId"] == "19" and data["autoClickedApply"] is True, "Auto-applied Discount ID 19")
    check(data["greenBannerAfterDiscount"] is True and data["cardUnlockedWithoutZipAfterDiscount"] is True, "Green banner & unlocked after $0")
elif mode == "mixed_cart_and_collapse":
    check(data["standTimeHiddenExpanded"] is True and data["customGiftBtnVisibleExpanded"] is True, "Only Stand Time hidden, custom Gift Cert preserved")
    check(data["mixedCartBannerHidden"] is True and data["mixedCartPaymentStillLockedWithoutZip"] is True, "Mixed Safety + Paid hides $0 banner")
    check(data["standTimeRestoredCollapsed"] and data["miscRestoredCollapsed"] and data["selectZipHiddenCollapsed"] and data["cardUnlockedCollapsed"], "Collapsed escape-hatch restores native controls")
elif mode == "shared_wrapper_and_escape":
    check(data["zeroPriceShowsError"] is True, "$0 price shows inline error")
    check(data["escapedPromptToSubmenu"] is True and data["escapedSubmenuToHome"] is True, "Escape navigates Prompt -> Submenu -> Home")
    check(data["sharedBoxStayedVisible"] and data["sharedPriceStayedVisible"] and data["sharedEmpHidden"], "Shared wrapper kept Price visible while hiding Employee")
    check(data["descLinkCollapsedRow"] is True, "Clicking description link collapsed row")
elif mode == "payment_ttl_expired":
    check(data["finishSaleClicks"] == 0, "Expired sessionStorage token MUST NOT auto-click Finish Sale")
elif mode == "payment_nonzero_blocked":
    check(data["finishSaleClicks"] == 0, "Non-zero $200 payment screen MUST NOT auto-click Finish Sale")
elif mode == "payment_zero_allowed":
    check(data["finishSaleClicks"] == 1, "Fresh token on $0.00 payment screen clicks Finish Sale once")

print(f"[OK] Scenario {mode} passed.")
' "${mode}"
  }

  for scenario in \
    e2e \
    zero_gate \
    native_cust \
    location_sm \
    fleet_discount_loop \
    mixed_cart_and_collapse \
    shared_wrapper_and_escape \
    payment_ttl_expired \
    payment_nonzero_blocked \
    payment_zero_allowed; do
    run_mode "${scenario}"
  done
  echo "[PASS] All 10 headless Chrome runtime integration scenarios passed."
fi
