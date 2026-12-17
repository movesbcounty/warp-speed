#!/usr/bin/env python3
"""
Static Repository & Cross-File Validator (`tests/validate_repo.py`)

Verifies without requiring Node/npm:
  1. `manifest.json` validity, Manifest V3 fields, `"storage"` permission, and existence of all declared popup & content-script assets.
  2. Version parity between `manifest.json` and `config.js`.
  3. Balanced braces and zero unused `.bici-*` CSS classes across `styles.css` and `popup.css`.
  4. Zero dead module exports (`config.js`, `core.js`, `lightspeed-adapter.js`) and zero leaked test hooks/selectors in runtime assets.
  5. Absence of machine-specific paths (`/Users/`), hardcoded staff names, or escaped dollars inside Markdown code spans.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def fail(msg: str) -> None:
    print(f"[FAIL] {msg}", file=sys.stderr)
    sys.exit(1)


def validate_manifest_and_version() -> tuple[list[Path], str]:
    manifest_path = REPO_ROOT / "manifest.json"
    if not manifest_path.exists():
        fail("manifest.json is missing")

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        fail(f"manifest.json invalid JSON: {exc}")

    if manifest.get("manifest_version") != 3:
        fail("manifest.json must declare manifest_version = 3")

    manifest_version = manifest.get("version")
    if not manifest_version or not re.match(r"^\d+\.\d+\.\d+$", manifest_version):
        fail(f"Invalid manifest version: {manifest_version!r}")

    scripts = manifest.get("content_scripts", [])
    if not scripts:
        fail("manifest.json has no content_scripts entry")

    perms = manifest.get("permissions", [])
    if "storage" not in perms:
        fail("manifest.json must declare 'storage' permission for operating mode persistence")

    action = manifest.get("action", {})
    popup_rel = action.get("default_popup")
    if not popup_rel or not (REPO_ROOT / popup_rel).exists():
        fail(f"manifest.json action.default_popup missing or not found: {popup_rel!r}")

    required_icon_sizes = {"16", "32", "48", "128"}
    for icon_block_name, icon_map in [("icons", manifest.get("icons")), ("action.default_icon", action.get("default_icon"))]:
        if not isinstance(icon_map, dict) or set(icon_map.keys()) != required_icon_sizes:
            fail(f"manifest.json {icon_block_name} must declare sizes {sorted(required_icon_sizes)}")
        for sz, rel_icon in icon_map.items():
            icon_file = REPO_ROOT / rel_icon
            if not icon_file.exists():
                fail(f"Icon declared in manifest.json ({icon_block_name}[{sz}]) missing: {rel_icon}")
            if not icon_file.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                fail(f"Icon file is not a valid PNG: {rel_icon}")

    popup_html = (REPO_ROOT / popup_rel).read_text(encoding="utf-8")
    for asset_rel in re.findall(r'(?:href|src)="([^"]+)"', popup_html):
        if not (REPO_ROOT / asset_rel).exists():
            fail(f"Asset referenced in {popup_rel} does not exist: {asset_rel}")

    js_paths: list[Path] = []
    for block in scripts:
        for rel in block.get("css", []) + block.get("js", []):
            full = REPO_ROOT / rel
            if not full.exists():
                fail(f"Asset declared in manifest.json does not exist: {rel}")
            if rel.endswith(".js") and full not in js_paths:
                js_paths.append(full)

    popup_js = REPO_ROOT / "popup.js"
    if popup_js.exists() and popup_js not in js_paths:
        js_paths.append(popup_js)

    config_text = (REPO_ROOT / "config.js").read_text(encoding="utf-8")
    m = re.search(r'version:\s*"([^"]+)"', config_text)
    if not m:
        fail("Could not find `version` string in config.js")
    config_version = m.group(1)
    if config_version != manifest_version:
        fail(f"Version drift: manifest.json={manifest_version} vs config.js={config_version}")

    if (REPO_ROOT / "lightspeed-config.json").exists():
        fail("Duplicate lightspeed-config.json still present; config.js must remain single source of truth")

    print(f"[OK] manifest.json & config.js version parity verified (v{manifest_version})")
    return js_paths, manifest_version


def validate_css_and_selectors(js_paths: list[Path]) -> None:
    css_path = REPO_ROOT / "styles.css"
    css_text = css_path.read_text(encoding="utf-8")
    stripped_css = re.sub(r"/\*.*?\*/", "", css_text, flags=re.DOTALL)

    open_braces = stripped_css.count("{")
    close_braces = stripped_css.count("}")
    if open_braces != close_braces or open_braces == 0:
        fail(f"Unbalanced braces in styles.css: '{{'={open_braces}, '}}'={close_braces}")

    if 'button[data-automation="customAddItemButton"]' in stripped_css:
        fail("Over-broad customAddItemButton selector found in styles.css")

    css_classes = set(re.findall(r"\.(bici-[a-zA-Z0-9_-]+)", stripped_css))
    combined_js = "\n".join(p.read_text(encoding="utf-8") for p in js_paths)
    js_classes = set(re.findall(r"\b(bici-[a-zA-Z0-9_-]+)\b", combined_js))

    unused_in_js = sorted(css_classes - js_classes)
    if unused_in_js:
        fail(f"Orphaned CSS classes in styles.css never referenced in JS: {unused_in_js}")

    popup_css_path = REPO_ROOT / "popup.css"
    if popup_css_path.exists():
        popup_css_text = re.sub(r"/\*.*?\*/", "", popup_css_path.read_text(encoding="utf-8"), flags=re.DOTALL)
        p_open = popup_css_text.count("{")
        p_close = popup_css_text.count("}")
        if p_open != p_close or p_open == 0:
            fail(f"Unbalanced braces in popup.css: '{{'={p_open}, '}}'={p_close}")
        popup_classes = set(re.findall(r"\.(bici-[a-zA-Z0-9_-]+)", popup_css_text))
        popup_refs_text = (REPO_ROOT / "popup.html").read_text(encoding="utf-8") + "\n" + combined_js
        used_popup_classes = set(re.findall(r"\b(bici-[a-zA-Z0-9_-]+)\b", popup_refs_text))
        unused_popup = sorted(popup_classes - used_popup_classes)
        if unused_popup:
            fail(f"Orphaned CSS classes in popup.css: {unused_popup}")

    print(f"[OK] styles.css & popup.css validated ({open_braces} rule blocks, {len(css_classes)} active .bici-* classes, 0 orphaned)")


def validate_hygiene_and_portability(js_paths: list[Path], manifest_version: str) -> None:
    banned_patterns = [
        (r"/Users/", "Hardcoded local macOS /Users/ path"),
        (r"\blynneal\b", "Hardcoded staff first name"),
        (r"\bdahmen\b", "Hardcoded staff last name"),
    ]
    files_to_scan = js_paths + [
        REPO_ROOT / "styles.css",
        REPO_ROOT / "popup.css",
        REPO_ROOT / "popup.html",
        REPO_ROOT / "manifest.json",
    ]
    tests_dir = REPO_ROOT / "tests"
    if tests_dir.exists():
        for p in tests_dir.iterdir():
            if p.is_file() and p.name != "validate_repo.py":
                files_to_scan.append(p)

    for file_path in files_to_scan:
        content = file_path.read_text(encoding="utf-8")
        for pat, desc in banned_patterns:
            if re.search(pat, content, flags=re.IGNORECASE):
                fail(f"{desc} found in {file_path.relative_to(REPO_ROOT)}")

    runtime_only_files = js_paths + [
        REPO_ROOT / "styles.css",
        REPO_ROOT / "popup.css",
        REPO_ROOT / "popup.html",
    ]
    runtime_banned = [
        (r"window\.__", "Ad-hoc window.__ global or test hook in production code"),
        (r"[.#]mock-", "Test-harness mock selector in production code"),
        (
            r"\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b",
            "Direct innerHTML/outerHTML/insertAdjacentHTML sink (triggers Mozilla AMO linter warning)",
        ),
    ]
    for file_path in runtime_only_files:
        content = file_path.read_text(encoding="utf-8")
        for pat, desc in runtime_banned:
            if re.search(pat, content):
                fail(f"{desc} found in {file_path.relative_to(REPO_ROOT)}")
        if file_path.name != "config.js" and "187892" in content:
            fail(f"Tenant account ID leaked outside config.js in {file_path.relative_to(REPO_ROOT)}")

    for md_path in sorted(REPO_ROOT.glob("*.md")):
        md_raw = md_path.read_text(encoding="utf-8")
        if f"v{manifest_version}" not in md_raw:
            fail(f"{md_path.name} does not reference current release v{manifest_version} (doc version drift)")
        md_no_fences = re.sub(r"```.*?```", "", md_raw, flags=re.DOTALL)
        for code_span in re.findall(r"`[^`\n]+`", md_no_fences):
            if r"\$" in code_span:
                fail(f"Backslash-escaped dollar found inside inline backticks in {md_path.name}: {code_span}")
        md_prose = re.sub(r"`[^`\n]+`", "", md_no_fences)
        for line_no, line in enumerate(md_prose.splitlines(), start=1):
            if line.lstrip().startswith("|") and re.search(r"<br\s*/?>", line, flags=re.IGNORECASE):
                fail(f"<br> tag inside Markdown table in {md_path.name}:{line_no}")
            if re.search(r"(?<!~)~(?=\d|\\?\$)", line):
                fail(f"Bare '~' approximation tilde (GFM strikethrough risk) in {md_path.name}:{line_no}")

    print(f"[OK] Portability & hygiene scan passed across {len(files_to_scan)} files")


def validate_module_exports_used(js_paths: list[Path]) -> None:
    by_name = {p.name: p.read_text(encoding="utf-8") for p in js_paths}
    other_than_config = "\n".join(txt for name, txt in by_name.items() if name != "config.js")
    for cfg_prop in re.findall(r"namespace\.([a-zA-Z0-9_]+)\s*=", by_name.get("config.js", "")):
        if not re.search(rf"\b{re.escape(cfg_prop)}\b", other_than_config):
            fail(f"Unused top-level namespace.{cfg_prop} export in config.js")

    for mod_file, ns_prop in [("core.js", "Core"), ("lightspeed-adapter.js", "Adapter")]:
        src = by_name.get(mod_file, "")
        m = re.search(rf"namespace\.{ns_prop}\s*=\s*\{{([^}}]+)\}}", src, flags=re.DOTALL)
        if not m:
            fail(f"Could not parse namespace.{ns_prop} export block in {mod_file}")
        exported = [tok.strip() for tok in m.group(1).split(",") if tok.strip()]
        other_sources = "\n".join(txt for name, txt in by_name.items() if name != mod_file)
        unused_exports = [sym for sym in exported if not re.search(rf"\b{re.escape(sym)}\b", other_sources)]
        if unused_exports:
            fail(f"Dead/unused exported symbols in {mod_file} ({ns_prop}): {unused_exports}")
    print("[OK] Zero dead module exports in Core and Adapter")


def validate_config_keys_used(js_paths: list[Path]) -> None:
    by_name = {p.name: p.read_text(encoding="utf-8") for p in js_paths}
    config_src = by_name.get("config.js", "")
    other_than_config = "\n".join(txt for name, txt in by_name.items() if name != "config.js")

    checked_total = 0
    for section in ("limitsAndTiming", "messages", "storageKeys"):
        m = re.search(rf"\b{section}:\s*\{{([^}}]+)\}}", config_src, flags=re.DOTALL)
        if not m:
            fail(f"Could not parse CONFIG.{section} block in config.js")
        keys = re.findall(r"^\s*([a-zA-Z0-9_]+)\s*:", m.group(1), flags=re.MULTILINE)
        if not keys:
            fail(f"No keys found in CONFIG.{section}")
        unused = [k for k in keys if not re.search(rf"\b{re.escape(k)}\b", other_than_config)]
        if unused:
            fail(f"Unused/dead keys in CONFIG.{section}: {unused}")
        checked_total += len(keys)

    print(f"[OK] All {checked_total} CONFIG.limitsAndTiming / messages / storageKeys entries actively referenced")


def validate_firefox_manifest_generation() -> None:
    scripts_dir = REPO_ROOT / "scripts"
    if str(scripts_dir) not in sys.path:
        sys.path.insert(0, str(scripts_dir))
    import build_firefox_package  # type: ignore

    fx_manifest = json.loads(build_firefox_package.build_firefox_manifest_bytes().decode("utf-8"))
    root_manifest = json.loads((REPO_ROOT / "manifest.json").read_text(encoding="utf-8"))
    if "browser_specific_settings" in root_manifest:
        fail("Root manifest.json must stay Chrome-clean without browser_specific_settings")

    gecko = (fx_manifest.get("browser_specific_settings") or {}).get("gecko") or {}
    if gecko.get("id") != "warp-speed@movesbcounty.org":
        fail(f"Unexpected Firefox gecko.id: {gecko.get('id')!r}")
    if gecko.get("strict_min_version") != "142.0":
        fail(f"Unexpected Firefox strict_min_version: {gecko.get('strict_min_version')!r}")
    if gecko.get("data_collection_permissions") != {"required": ["none"]}:
        fail(f"Unexpected Firefox data_collection_permissions: {gecko.get('data_collection_permissions')!r}")
    print(f"[OK] Firefox AMO Manifest V3 generator verified ({gecko['id']}, Firefox >= {gecko['strict_min_version']})")


def main() -> None:
    js_paths, manifest_version = validate_manifest_and_version()
    validate_firefox_manifest_generation()
    validate_css_and_selectors(js_paths)
    validate_module_exports_used(js_paths)
    validate_config_keys_used(js_paths)
    validate_hygiene_and_portability(js_paths, manifest_version)
    print("[PASS] Static repository validation succeeded.")


if __name__ == "__main__":
    main()
