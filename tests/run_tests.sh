#!/usr/bin/env bash
# Wrapper for the cross-platform test runner (`python3 tests/run_tests.py` on macOS/Linux; `py -3 tests\run_tests.py` on Windows)
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec python3 "${SCRIPT_DIR}/run_tests.py" "$@"
