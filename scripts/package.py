#!/usr/bin/env python3
"""Build distribution packages for YTS Magnet Assistant.

Produces store-ready archives in dist/:
  - yts-magnet-assistant-v<version>-chrome.zip   (Chrome Web Store / Edge / Brave)
  - yts-magnet-assistant-v<version>-firefox.xpi  (Firefox AMO / Gecko)
  - SHA256SUMS.txt                               (Checksums for release verification)
"""

from __future__ import annotations

import hashlib
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
MANIFEST_PATH = ROOT / "manifest.json"
PACKAGE_SLUG = "yts-magnet-assistant"

RUNTIME_FILES = [
    "LICENSE",
    "options.html",
    "options.js",
    "ytsma.css",
    "ytsma.js",
]

RUNTIME_DIRS = [
    "core",
    "icons",
    "platform",
    "ui",
]

IGNORED_NAMES = {
    ".DS_Store",
    "Thumbs.db",
}


def load_and_validate_manifest() -> dict:
    if not MANIFEST_PATH.is_file():
        raise FileNotFoundError(f"Missing manifest: {MANIFEST_PATH}")

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    for key in ("manifest_version", "name", "version", "description"):
        if not manifest.get(key):
            raise ValueError(f"manifest.json is missing required field: {key}")

    referenced_paths: list[str] = []
    for icon_path in manifest.get("icons", {}).values():
        referenced_paths.append(icon_path)

    options_page = manifest.get("options_ui", {}).get("page")
    if options_page:
        referenced_paths.append(options_page)

    for script in manifest.get("content_scripts", []):
        referenced_paths.extend(script.get("js", []))
        referenced_paths.extend(script.get("css", []))

    missing = []
    for raw_rel in referenced_paths:
        rel = Path(raw_rel.lstrip("./"))
        if not (ROOT / rel).is_file():
            missing.append(raw_rel)

    if missing:
        raise FileNotFoundError(
            "manifest.json references missing files: " + ", ".join(sorted(missing))
        )

    return manifest


def collect_runtime_files() -> list[Path]:
    files: set[Path] = set()

    for rel in RUNTIME_FILES:
        path = ROOT / rel
        if not path.is_file():
            raise FileNotFoundError(f"Expected runtime file not found: {rel}")
        files.add(path)

    for rel_dir in RUNTIME_DIRS:
        dir_path = ROOT / rel_dir
        if not dir_path.is_dir():
            raise FileNotFoundError(f"Expected runtime directory not found: {rel_dir}")
        for path in dir_path.rglob("*"):
            if path.is_file() and path.name not in IGNORED_NAMES and not path.name.startswith("."):
                files.add(path)

    return sorted(files, key=lambda p: p.relative_to(ROOT).as_posix())


def build_archive(output_path: Path, manifest: dict, files: list[Path]) -> tuple[int, str]:
    manifest_bytes = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")

    with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.writestr("manifest.json", manifest_bytes)
        for file_path in files:
            arcname = file_path.relative_to(ROOT).as_posix()
            zf.write(file_path, arcname)

    digest = hashlib.sha256(output_path.read_bytes()).hexdigest()
    return output_path.stat().st_size, digest


def main() -> int:
    manifest = load_and_validate_manifest()
    version = manifest["version"]
    runtime_files = collect_runtime_files()

    DIST_DIR.mkdir(parents=True, exist_ok=True)

    # Chromium/Chrome Web Store package: omit Gecko-only key to avoid manifest warnings.
    chrome_manifest = dict(manifest)
    chrome_manifest.pop("browser_specific_settings", None)
    chrome_archive = DIST_DIR / f"{PACKAGE_SLUG}-v{version}-chrome.zip"

    # Firefox/AMO package: preserve browser_specific_settings.gecko intact.
    firefox_archive = DIST_DIR / f"{PACKAGE_SLUG}-v{version}-firefox.xpi"

    targets = [
        ("Chrome/Edge/Brave", chrome_archive, chrome_manifest),
        ("Firefox", firefox_archive, manifest),
    ]

    checksum_lines: list[str] = []
    entry_count = len(runtime_files) + 1  # +1 for manifest.json

    for label, archive_path, target_manifest in targets:
        size_bytes, digest = build_archive(archive_path, target_manifest, runtime_files)
        checksum_lines.append(f"{digest}  {archive_path.name}")
        print(
            f"[{label}] {archive_path.relative_to(ROOT)} "
            f"({size_bytes:,} bytes, {entry_count} files)\n"
            f"  SHA-256: {digest}"
        )

    checksums_path = DIST_DIR / "SHA256SUMS.txt"
    checksums_path.write_text("\n".join(checksum_lines) + "\n", encoding="utf-8")
    print(f"[Checksums] {checksums_path.relative_to(ROOT)}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
