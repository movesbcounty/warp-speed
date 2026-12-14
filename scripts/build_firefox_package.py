#!/usr/bin/env python3
"""Build a clean, deterministic Mozilla Add-ons (AMO) Firefox Manifest V3 bundle
(`dist/move-warp-speed-firefox-v<version>.zip`) and an unpacked local testing folder (`dist/firefox/`).

Keeps the root `manifest.json` Chrome-clean (avoiding Chrome's unrecognized-key warning on
`browser_specific_settings`) while injecting Mozilla's required Gecko Manifest V3 metadata:
  - `browser_specific_settings.gecko.id = "warp-speed@movesbcounty.org"`
  - `browser_specific_settings.gecko.strict_min_version = "142.0"` (Firefox 142+ required for data_collection_permissions)
  - `browser_specific_settings.gecko.data_collection_permissions = {"required": ["none"]}`
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

from build_cws_package import DIST_DIR, REPO_ROOT, collect_runtime_files

FIREFOX_ADDON_ID = "warp-speed@movesbcounty.org"
FIREFOX_MIN_VERSION = "142.0"


def build_firefox_manifest_bytes() -> bytes:
    manifest_path = REPO_ROOT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["browser_specific_settings"] = {
        "gecko": {
            "id": FIREFOX_ADDON_ID,
            "strict_min_version": FIREFOX_MIN_VERSION,
            "data_collection_permissions": {
                "required": ["none"],
            },
        }
    }
    return (json.dumps(manifest, indent=2) + "\n").encode("utf-8")


def main() -> None:
    subprocess.run([sys.executable, str(REPO_ROOT / "tests" / "validate_repo.py")], check=True)
    version, files = collect_runtime_files()
    firefox_manifest_bytes = build_firefox_manifest_bytes()

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    out_zip = DIST_DIR / f"move-warp-speed-firefox-v{version}.zip"
    unpacked_dir = DIST_DIR / "firefox"

    if unpacked_dir.exists():
        shutil.rmtree(unpacked_dir)
    unpacked_dir.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in files:
            rel_posix = path.relative_to(REPO_ROOT).as_posix()
            payload = firefox_manifest_bytes if rel_posix == "manifest.json" else path.read_bytes()

            info = zipfile.ZipInfo(rel_posix, date_time=(2026, 12, 9, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, payload)

            target_file = unpacked_dir / rel_posix
            target_file.parent.mkdir(parents=True, exist_ok=True)
            target_file.write_bytes(payload)

    print(
        f"[PASS] Built Firefox AMO bundle: {out_zip} ({out_zip.stat().st_size:,} bytes, {len(files)} files)"
    )
    print(f"[PASS] Staged unpacked Firefox debug folder: {unpacked_dir}")
    for path in files:
        print(f"   - {path.relative_to(REPO_ROOT).as_posix()}")


if __name__ == "__main__":
    main()
