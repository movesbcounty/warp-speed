#!/usr/bin/env python3
"""Build a clean, deterministic Chrome Web Store upload bundle (`dist/move-warp-speed-v<version>.zip`).

Includes ONLY the runtime Manifest V3 assets declared by `manifest.json` and `popup.html`
(excluding `.git/`, `tests/`, `scripts/`, and `.md` documentation files).
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_ROOT / "dist"
DETERMINISTIC_ZIP_TIMESTAMP = (2026, 12, 9, 0, 0, 0)


def write_deterministic_zip(out_zip: Path, entries: list[tuple[str, bytes]]) -> None:
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel_posix, payload in entries:
            info = zipfile.ZipInfo(rel_posix, date_time=DETERMINISTIC_ZIP_TIMESTAMP)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, payload)


def collect_runtime_files() -> tuple[str, list[Path]]:
    manifest_path = REPO_ROOT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    version = manifest["version"]

    ordered_rels: list[str] = ["manifest.json"]

    def add_rel(rel: str) -> None:
        if rel and rel not in ordered_rels:
            full = REPO_ROOT / rel
            if not full.is_file():
                raise FileNotFoundError(f"Runtime asset missing: {rel}")
            ordered_rels.append(rel)

    for rel in (manifest.get("icons") or {}).values():
        add_rel(rel)

    action = manifest.get("action") or {}
    for rel in (action.get("default_icon") or {}).values():
        add_rel(rel)

    popup_rel = action.get("default_popup")
    if popup_rel:
        add_rel(popup_rel)
        popup_html = (REPO_ROOT / popup_rel).read_text(encoding="utf-8")
        for ref in re.findall(r'(?:href|src)="([^"]+)"', popup_html):
            add_rel(ref)

    for cs in manifest.get("content_scripts") or []:
        for rel in (cs.get("css") or []) + (cs.get("js") or []):
            add_rel(rel)

    return version, [REPO_ROOT / r for r in ordered_rels]


def main() -> None:
    subprocess.run([sys.executable, str(REPO_ROOT / "tests" / "validate_repo.py")], check=True)
    version, files = collect_runtime_files()
    out_zip = DIST_DIR / f"move-warp-speed-v{version}.zip"
    entries = [(path.relative_to(REPO_ROOT).as_posix(), path.read_bytes()) for path in files]
    write_deterministic_zip(out_zip, entries)

    print(f"[PASS] Built Chrome Web Store bundle: {out_zip} ({out_zip.stat().st_size:,} bytes, {len(files)} files)")
    for rel_posix, _ in entries:
        print(f"   - {rel_posix}")


if __name__ == "__main__":
    main()
