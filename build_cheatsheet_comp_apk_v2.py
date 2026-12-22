#!/usr/bin/env python3
"""
build_cheatsheet_comp_apk.py
Repairs cheatsheets-signed.apk without the original source folder and outputs
a hardened, aligned, v1/v2/v3-signed cheatsheet-comp.apk ready for Android.

Environment assumptions (Debian/Ubuntu on Android Linux Terminal):
 - Input APK: /mnt/shared/Download/cheatsheets-signed.apk
 - Output APK: /mnt/shared/Download/cheatsheet-comp.apk
 - Runtime: python3 (>=3.9), apktool, zipalign, apksigner, aapt, keytool
 - Work dir: ~/.local/share/cheatsheet-comp/ (0700)
"""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import secrets
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path

ANDROID_NS = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ANDROID_NS)

DEFAULT_INPUT = Path("/mnt/shared/Download/cheatsheets-signed.apk")
DEFAULT_OUTPUT = Path("/mnt/shared/Download/cheatsheet-comp.apk")
DEFAULT_BASE_DIR = Path.home() / ".local" / "share" / "cheatsheet-comp"

MAX_ZIP_ENTRIES = 5000
MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024  # 50 MiB cap
MAX_MANIFEST_BYTES = 2 * 1024 * 1024  # 2 MiB cap
MAX_ASSET_FILES = 2000
MAX_ASSET_BYTES = 40 * 1024 * 1024  # 40 MiB cap
MAX_COMPRESSION_RATIO = 100
COMPRESSION_RATIO_MIN_BYTES = 1024 * 1024  # enforce ratio check above 1 MiB
STALE_TMP_AGE_SECONDS = 3600  # 60 minutes
CMD_TIMEOUT_SECONDS = 120

ALLOWED_TRAVERSAL_MAP = {"../dex/classes.dex": "classes.dex"}
ALLOWED_ASSET_EXTS = {
    ".html", ".htm", ".css", ".js", ".mjs", ".json",
    ".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico",
    ".woff", ".woff2", ".txt", ".md",
}
SKIP_ASSET_DIRS = {"node_modules", "__pycache__"}
WEBVIEW_RISK_MARKERS = (
    b"setJavaScriptEnabled",
    b"addJavascriptInterface",
    b"setAllowFileAccessFromFileURLs",
    b"setAllowUniversalAccessFromFileURLs",
)

ANSI_OSC_RE = re.compile(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)")
ANSI_CSI_RE = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")
CTRL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")


def sanitize_terminal_text(text: str) -> str:
    """Strip ANSI escape sequences and control characters from untrusted output."""
    cleaned = ANSI_OSC_RE.sub("", text)
    cleaned = ANSI_CSI_RE.sub("", cleaned)
    return CTRL_CHARS_RE.sub("", cleaned)


def open_regular_readonly(path: Path) -> int:
    """Open path read-only without following symlinks (when O_NOFOLLOW is supported)."""
    if path.is_symlink():
        raise RuntimeError(f"Refusing symlink path: {path}")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    try:
        fd = os.open(path, flags)
    except OSError as exc:
        raise RuntimeError(f"Failed to safely open {path}: {exc}") from exc
    st = os.fstat(fd)
    if not stat.S_ISREG(st.st_mode):
        os.close(fd)
        raise RuntimeError(f"Path is not a regular file: {path}")
    return fd


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    fd = open_regular_readonly(path)
    with os.fdopen(fd, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure_private_dir(path: Path) -> None:
    if path.is_symlink():
        raise RuntimeError(f"Refusing symlink directory: {path}")
    if path.exists() and not path.is_dir():
        raise RuntimeError(f"Expected directory but found non-directory: {path}")
    path.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(path, 0o700)
    except OSError:
        pass


def reap_stale_tmp(
    directory: Path,
    *,
    prefix: str = ".tmp.",
    max_age_s: int = STALE_TMP_AGE_SECONDS,
) -> int:
    """Remove stale staging entries matching prefix older than max_age_s."""
    removed = 0
    if not directory.exists() or directory.is_symlink() or not directory.is_dir():
        return 0
    now = time.time()
    for entry in directory.iterdir():
        if not entry.name.startswith(prefix):
            continue
        try:
            if entry.is_symlink():
                continue
            if now - entry.stat().st_mtime > max_age_s:
                if entry.is_dir():
                    shutil.rmtree(entry)
                else:
                    entry.unlink()
                removed += 1
        except OSError:
            continue
    return removed


def run_cmd(
    args: list[str],
    *,
    env: dict[str, str] | None = None,
    timeout: int = CMD_TIMEOUT_SECONDS,
    check: bool = True,
) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(
        args,
        shell=False,
        capture_output=True,
        text=True,
        errors="replace",
        timeout=timeout,
        env=env,
        check=False,
    )
    if check and proc.returncode != 0:
        raise RuntimeError(
            f"Command failed ({proc.returncode}): {args[0]}\n"
            f"STDOUT:\n{sanitize_terminal_text(proc.stdout.strip())}\n"
            f"STDERR:\n{sanitize_terminal_text(proc.stderr.strip())}"
        )
    return proc


def check_dependencies(require_build_tools: bool = True) -> None:
    tools = ["apktool", "zipalign", "apksigner", "aapt", "keytool"]
    missing = [t for t in tools if shutil.which(t) is None]
    if missing and require_build_tools:
        pkg_map = {
            "apktool": "apktool",
            "zipalign": "zipalign",
            "apksigner": "apksigner",
            "aapt": "aapt",
            "keytool": "default-jre-headless",
        }
        apt_pkgs: list[str] = []
        for tool in missing:
            pkg = pkg_map[tool]
            if pkg not in apt_pkgs:
                apt_pkgs.append(pkg)
        raise RuntimeError(
            f"Missing required tools: {', '.join(missing)}\n"
            f"Install with: sudo apt update && sudo apt install -y {' '.join(apt_pkgs)}"
        )


def validate_build_args(args: argparse.Namespace) -> None:
    if args.min_sdk < 21 or args.target_sdk < args.min_sdk or args.target_sdk > 40:
        raise RuntimeError(
            f"Invalid SDK range: minSdk={args.min_sdk}, targetSdk={args.target_sdk} "
            "(expected 21 <= minSdk <= targetSdk <= 40)"
        )
    if args.version_code < 1:
        raise RuntimeError(f"--version-code must be >= 1 (got {args.version_code})")
    if not re.fullmatch(r"[A-Za-z0-9._+-]{1,32}", args.version_name):
        raise RuntimeError(f"Invalid --version-name: {args.version_name!r}")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", args.alias):
        raise RuntimeError(f"Invalid --alias: {args.alias!r}")
    if args.input.is_symlink():
        raise RuntimeError(f"Refusing symlink input APK: {args.input}")
    if args.output.is_symlink():
        raise RuntimeError(f"Refusing symlink output APK: {args.output}")
    if args.input.resolve() == args.output.resolve():
        raise RuntimeError("--input and --output must differ to preserve rollback baseline")
    if args.input.exists() and args.output.exists():
        try:
            if os.path.samefile(args.input, args.output):
                raise RuntimeError("--input and --output refer to the same file (hardlink)")
        except OSError:
            pass
    if args.assets_dir is not None:
        if args.assets_dir.is_symlink() or not args.assets_dir.is_dir():
            raise RuntimeError(f"Invalid --assets-dir: {args.assets_dir}")


def is_safe_zip_member(name: str, *, allow_dir: bool = False) -> bool:
    if not name or "\x00" in name or "\\" in name or name.startswith("/"):
        return False
    if re.match(r"^[A-Za-z]:", name):
        return False
    check = name[:-1] if (allow_dir and name.endswith("/")) else name
    if not check or check.endswith("/"):
        return False
    parts = check.split("/")
    return all(part not in ("", ".", "..") for part in parts)


def _is_signature_meta_file(name: str) -> bool:
    """Return True only for top-level JAR/APK signature metadata under META-INF/."""
    upper_name = name.upper()
    if not upper_name.startswith("META-INF/"):
        return False
    rel = upper_name[len("META-INF/"):]
    if "/" in rel:
        return False
    return (
        rel in ("MANIFEST.MF", "INDEX.LIST")
        or rel.startswith("SIG-")
        or rel.endswith((".SF", ".RSA", ".DSA", ".EC"))
    )


def sanitize_apk_archive(src_apk: Path, clean_apk: Path) -> dict[str, object]:
    """
    Strip top-level META-INF signature files (preserving META-INF/services/*),
    normalize ONLY '../dex/classes.dex' -> 'classes.dex', reject traversal/symlinks/
    encrypted entries, stream-enforce zip-bomb bounds, and keep resources.arsc
    uncompressed (ZIP_STORED).
    """
    seen_names: set[str] = set()
    normalized_entries: list[str] = []
    stripped_meta: list[str] = []
    total_uncompressed = 0
    index_html_bytes = b""
    index_html_present = False
    has_native_libs = False
    dex_risk_hits: set[str] = set()

    src_fd = open_regular_readonly(src_apk)
    with os.fdopen(src_fd, "rb") as src_f:
        with zipfile.ZipFile(src_f, "r") as z_in:
            infos = z_in.infolist()
            if len(infos) > MAX_ZIP_ENTRIES:
                raise RuntimeError(f"APK has too many entries ({len(infos)} > {MAX_ZIP_ENTRIES})")

            with zipfile.ZipFile(clean_apk, "w") as z_out:
                for item in infos:
                    raw_name = item.filename
                    if item.flag_bits & 0x1:
                        raise RuntimeError(f"Encrypted zip entry rejected: {raw_name!r}")

                    unix_mode = (item.external_attr >> 16) & 0o170000
                    if unix_mode != 0 and unix_mode not in (stat.S_IFREG, stat.S_IFDIR):
                        raise RuntimeError(
                            f"Non-regular zip entry rejected ({oct(unix_mode)}): {raw_name!r}"
                        )

                    if item.is_dir():
                        if not is_safe_zip_member(raw_name, allow_dir=True):
                            raise RuntimeError(f"Unsafe zip directory rejected: {raw_name!r}")
                        continue

                    if raw_name.upper().startswith("META-INF/"):
                        if not is_safe_zip_member(raw_name):
                            raise RuntimeError(f"Unsafe META-INF entry rejected: {raw_name!r}")
                        if _is_signature_meta_file(raw_name):
                            stripped_meta.append(raw_name)
                            continue

                    if raw_name in ALLOWED_TRAVERSAL_MAP:
                        target_name = ALLOWED_TRAVERSAL_MAP[raw_name]
                        normalized_entries.append(f"{raw_name} -> {target_name}")
                    else:
                        target_name = raw_name

                    if not is_safe_zip_member(target_name):
                        raise RuntimeError(f"Unsafe zip entry rejected (Zip Slip): {raw_name!r}")
                    if target_name in seen_names:
                        raise RuntimeError(f"Duplicate zip entry after normalization: {target_name!r}")
                    seen_names.add(target_name)

                    if item.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                        raise RuntimeError(
                            f"Unsupported compression method ({item.compress_type}): {raw_name!r}"
                        )
                    if item.file_size < 0 or item.file_size > MAX_ZIP_UNCOMPRESSED_BYTES:
                        raise RuntimeError(f"Entry exceeds max allowed size: {raw_name!r}")

                    chunks: list[bytes] = []
                    entry_bytes = 0
                    with z_in.open(item, "r") as member_f:
                        while True:
                            buf = member_f.read(65536)
                            if not buf:
                                break
                            entry_bytes += len(buf)
                            total_uncompressed += len(buf)
                            if total_uncompressed > MAX_ZIP_UNCOMPRESSED_BYTES:
                                raise RuntimeError(
                                    "APK payload exceeds maximum allowed uncompressed size limit (50 MiB)"
                                )
                            chunks.append(buf)

                    if (
                        item.compress_type == zipfile.ZIP_DEFLATED
                        and entry_bytes > COMPRESSION_RATIO_MIN_BYTES
                        and (item.compress_size <= 0 or (entry_bytes / item.compress_size) > MAX_COMPRESSION_RATIO)
                    ):
                        raise RuntimeError(f"Suspicious compression ratio on {raw_name!r}")

                    data = b"".join(chunks)

                    if target_name == "assets/cheatsheets/index.html":
                        index_html_present = True
                        index_html_bytes = data
                    elif target_name.startswith("lib/") and target_name.endswith(".so"):
                        has_native_libs = True
                    elif re.fullmatch(r"classes\d*\.dex", target_name):
                        for marker in WEBVIEW_RISK_MARKERS:
                            if marker in data:
                                dex_risk_hits.add(marker.decode("ascii"))

                    zi = zipfile.ZipInfo(target_name, date_time=(2026, 12, 16, 17, 50, 0))
                    zi.compress_type = (
                        zipfile.ZIP_STORED if target_name == "resources.arsc" else item.compress_type
                    )
                    zi.external_attr = 0o644 << 16
                    z_out.writestr(zi, data)

    if "classes.dex" not in seen_names:
        raise RuntimeError("Sanitized APK is missing root classes.dex")

    return {
        "entry_count": len(seen_names),
        "normalized": normalized_entries,
        "stripped_meta": stripped_meta,
        "total_uncompressed": total_uncompressed,
        "has_native_libs": has_native_libs,
        "dex_webview_markers": sorted(dex_risk_hits),
        "index_html_present": index_html_present,
        "index_html_size": len(index_html_bytes),
        "index_html_preview": sanitize_terminal_text(
            index_html_bytes.decode("utf-8", errors="replace")[:400]
        ),
    }


def _encode_png_rgba(size: int, pixel_fn) -> bytes:
    raw_rows = bytearray()
    for y in range(size):
        raw_rows.append(0)  # PNG filter type 0 (None)
        for x in range(size):
            raw_rows.extend(pixel_fn(x, y))

    def chunk(ctype: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(ctype + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def _card_icon_pixel(size: int, x: int, y: int, *, inset: float = 0.06, draw_bg: bool = True):
    bg = (11, 18, 16, 255)         # #0b1210
    card = (19, 31, 27, 255)       # #131f1b
    emerald = (16, 185, 129, 255)  # #10b981
    purple = (168, 85, 247, 255)   # #a855f7
    light = (241, 247, 244, 255)   # #f1f7f4
    trans = (0, 0, 0, 0)

    def inside_rounded(px: int, py: int, x0: int, y0: int, x1: int, y1: int, rad: float) -> bool:
        if px < x0 or px > x1 or py < y0 or py > y1:
            return False
        dx = max(x0 + rad - px, 0.0, px - (x1 - rad))
        dy = max(y0 + rad - py, 0.0, py - (y1 - rad))
        return (dx * dx + dy * dy) <= (rad * rad)

    scale = (1.0 - 2.0 * inset) / 0.88
    cx_min = int(size * inset)
    cy_min = int(size * inset)
    cx_max = size - cx_min - 1
    cy_max = size - cy_min - 1
    r_outer = (cx_max - cx_min) * 0.25
    border_w = max(3, int(size * 0.035 * scale))

    if draw_bg:
        if not inside_rounded(x, y, cx_min, cy_min, cx_max, cy_max, r_outer):
            return trans
        if not inside_rounded(
            x, y,
            cx_min + border_w, cy_min + border_w,
            cx_max - border_w, cy_max - border_w,
            max(4.0, r_outer - border_w),
        ):
            return emerald
        px_col = bg
    else:
        px_col = trans

    def map_pos(frac: float) -> int:
        return int(cx_min + (cx_max - cx_min) * ((frac - 0.06) / 0.88))

    if map_pos(0.20) <= x <= map_pos(0.80) and map_pos(0.20) <= y <= map_pos(0.80):
        px_col = card
    if map_pos(0.24) <= y <= map_pos(0.34):
        if map_pos(0.26) <= x <= map_pos(0.62):
            px_col = emerald
        elif map_pos(0.65) <= x <= map_pos(0.74):
            px_col = purple
    for bar_y, bar_end in ((0.44, 0.74), (0.56, 0.68), (0.68, 0.72)):
        if map_pos(bar_y) <= y <= map_pos(bar_y + 0.055):
            if map_pos(0.26) <= x <= map_pos(0.31):
                px_col = emerald
            elif map_pos(0.35) <= x <= map_pos(bar_end):
                px_col = light
    return px_col


def make_launcher_icon_png(size: int = 192) -> bytes:
    """Legacy rounded-square launcher icon (API < 26 fallback)."""
    return _encode_png_rgba(size, lambda x, y: _card_icon_pixel(size, x, y, inset=0.06, draw_bg=True))


def make_adaptive_icon_layers(size: int = 192) -> tuple[bytes, bytes]:
    """Solid dark slate background + safe-zone foreground PNG for Android 8+ adaptive icon."""
    bg_px = (11, 18, 16, 255)
    bg_png = _encode_png_rgba(size, lambda _x, _y: bg_px)
    fg_png = _encode_png_rgba(size, lambda x, y: _card_icon_pixel(size, x, y, inset=0.18, draw_bg=False))
    return bg_png, fg_png


def _has_existing_resource(decoded_dir: Path, stem: str) -> bool:
    res_dir = decoded_dir / "res"
    if not res_dir.is_dir():
        return False
    for folder in res_dir.iterdir():
        if folder.is_dir() and folder.name.startswith(("mipmap", "drawable")):
            for candidate in folder.iterdir():
                if candidate.stem == stem:
                    return True
    return False


def install_default_icons(decoded_dir: Path) -> str:
    """Install legacy + adaptive launcher icons only when no conflicting ic_launcher exists."""
    manifest_path = decoded_dir / "AndroidManifest.xml"
    current_icon = ""
    if manifest_path.is_file() and not manifest_path.is_symlink():
        raw = manifest_path.read_bytes()
        if b"<!DOCTYPE" not in raw and b"<!ENTITY" not in raw:
            root = ET.fromstring(raw)
            app = root.find("application")
            if app is not None:
                current_icon = app.attrib.get(f"{{{ANDROID_NS}}}icon", "")

    if current_icon and current_icon != "@mipmap/ic_launcher":
        return f"kept existing manifest icon ({sanitize_terminal_text(current_icon)})"
    if _has_existing_resource(decoded_dir, "ic_launcher"):
        return "kept existing ic_launcher resource (avoids duplicate resource clash)"

    mipmap_dir = decoded_dir / "res" / "mipmap-xxxhdpi"
    mipmap_dir.mkdir(parents=True, exist_ok=True)
    (mipmap_dir / "ic_launcher.png").write_bytes(make_launcher_icon_png(192))

    if (
        not _has_existing_resource(decoded_dir, "ic_launcher_bg")
        and not _has_existing_resource(decoded_dir, "ic_launcher_fg")
    ):
        bg_png, fg_png = make_adaptive_icon_layers(192)
        (mipmap_dir / "ic_launcher_bg.png").write_bytes(bg_png)
        (mipmap_dir / "ic_launcher_fg.png").write_bytes(fg_png)
        anydpi_dir = decoded_dir / "res" / "mipmap-anydpi-v26"
        anydpi_dir.mkdir(parents=True, exist_ok=True)
        adaptive_xml = (
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@mipmap/ic_launcher_bg"/>\n'
            '    <foreground android:drawable="@mipmap/ic_launcher_fg"/>\n'
            '</adaptive-icon>\n'
        )
        (anydpi_dir / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
        return "generated legacy + adaptive ic_launcher"
    return "generated legacy ic_launcher.png (adaptive layer names already present)"


def _has_main_launcher(component: ET.Element, name_attr: str) -> bool:
    for filt in component.findall("intent-filter"):
        actions = {a.attrib.get(name_attr, "") for a in filt.findall("action")}
        cats = {c.attrib.get(name_attr, "") for c in filt.findall("category")}
        if "android.intent.action.MAIN" in actions and "android.intent.category.LAUNCHER" in cats:
            return True
    return False


def _atomic_write_bytes(path: Path, data: bytes, *, mode: int = 0o644) -> None:
    if path.is_symlink():
        raise RuntimeError(f"Refusing to overwrite symlink: {path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".tmp.{path.name}.", dir=str(path.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        try:
            os.chmod(tmp_path, mode)
        except OSError:
            pass
        os.replace(tmp_path, path)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise


def patch_manifest(manifest_path: Path, *, set_icon: bool) -> dict[str, object]:
    if manifest_path.is_symlink():
        raise RuntimeError(f"Refusing symlink AndroidManifest.xml: {manifest_path}")
    if manifest_path.stat().st_size > MAX_MANIFEST_BYTES:
        raise RuntimeError("AndroidManifest.xml unexpectedly exceeds 2 MiB")

    raw_xml = manifest_path.read_bytes()
    if b"<!DOCTYPE" in raw_xml or b"<!ENTITY" in raw_xml:
        raise RuntimeError("Refusing AndroidManifest.xml containing DTD/ENTITY declarations")

    root = ET.fromstring(raw_xml)
    name_attr = f"{{{ANDROID_NS}}}name"
    exported_attr = f"{{{ANDROID_NS}}}exported"

    pkg = root.attrib.get("package", "")
    removed_uses_sdk = False
    for el in list(root.findall("uses-sdk")):
        root.remove(el)
        removed_uses_sdk = True

    removed_perms: list[str] = []
    remaining_perms: list[str] = []
    for tag in ("uses-permission", "uses-permission-sdk-23"):
        for perm in list(root.findall(tag)):
            pname = perm.attrib.get(name_attr, "")
            if pname == "android.permission.WRITE_EXTERNAL_STORAGE":
                root.remove(perm)
                removed_perms.append(f"{tag}:{pname}")
            else:
                remaining_perms.append(f"{tag}:{pname}" if tag != "uses-permission" else pname)

    for attr in ("versionCode", "versionName"):
        root.attrib.pop(f"{{{ANDROID_NS}}}{attr}", None)

    app = root.find("application")
    if app is None:
        raise RuntimeError("AndroidManifest.xml is missing <application>")

    app.attrib[f"{{{ANDROID_NS}}}allowBackup"] = "false"
    app.attrib[f"{{{ANDROID_NS}}}usesCleartextTraffic"] = "false"
    app.attrib[f"{{{ANDROID_NS}}}debuggable"] = "false"
    nsc = app.attrib.get(f"{{{ANDROID_NS}}}networkSecurityConfig", "")
    if set_icon and f"{{{ANDROID_NS}}}icon" not in app.attrib:
        app.attrib[f"{{{ANDROID_NS}}}icon"] = "@mipmap/ic_launcher"

    exported_launcher = False
    exported_names: list[str] = []
    missing_exported: list[str] = []
    for tag in ("activity", "activity-alias", "service", "receiver"):
        for comp in app.findall(tag):
            cname = comp.attrib.get(name_attr, tag)
            if tag in ("activity", "activity-alias") and _has_main_launcher(comp, name_attr):
                comp.attrib[exported_attr] = "true"
                exported_launcher = True
                exported_names.append(f"{tag}:{cname}")
            elif comp.find("intent-filter") is not None and exported_attr not in comp.attrib:
                missing_exported.append(f"{tag}:{cname}")

    xml_bytes = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    _atomic_write_bytes(manifest_path, xml_bytes)

    return {
        "package": sanitize_terminal_text(pkg),
        "removed_uses_sdk": removed_uses_sdk,
        "removed_permissions": [sanitize_terminal_text(p) for p in removed_perms],
        "remaining_permissions": [sanitize_terminal_text(p) for p in remaining_perms],
        "exported_main_activity": exported_launcher,
        "exported_launchers": [sanitize_terminal_text(n) for n in exported_names],
        "missing_exported_components": [sanitize_terminal_text(c) for c in missing_exported],
        "network_security_config": sanitize_terminal_text(nsc),
        "icon_set": sanitize_terminal_text(app.attrib.get(f"{{{ANDROID_NS}}}icon", "")),
    }


def _replace_yaml_section(text: str, section: str, values: dict[str, str]) -> str:
    """Replace or append a top-level two-space-indented mapping block in apktool.yml."""
    block_lines = [f"{section}:"] + [f"  {k}: {v}" for k, v in values.items()]
    block = "\n".join(block_lines) + "\n"
    pattern = re.compile(rf"(?m)^{re.escape(section)}:\s*(?:\{{\}}|null)?\s*\n(?:[ \t]+.*\n?)*")
    if pattern.search(text):
        return pattern.sub(lambda _: block, text, count=1)
    eof_pattern = re.compile(rf"(?m)^{re.escape(section)}:\s*(?:\{{\}}|null)\s*$")
    if eof_pattern.search(text):
        return eof_pattern.sub(lambda _: block.rstrip("\n"), text, count=1)
    sep = "" if text.endswith("\n") else "\n"
    return f"{text}{sep}{block}"


def patch_apktool_yml(
    yml_path: Path,
    *,
    min_sdk: int,
    target_sdk: int,
    version_code: int,
    version_name: str,
) -> None:
    if yml_path.is_symlink():
        raise RuntimeError(f"Refusing symlink apktool.yml: {yml_path}")
    text = yml_path.read_text(encoding="utf-8")
    text = _replace_yaml_section(
        text,
        "sdkInfo",
        {
            "minSdkVersion": f"'{min_sdk}'",
            "targetSdkVersion": f"'{target_sdk}'",
        },
    )
    text = _replace_yaml_section(
        text,
        "versionInfo",
        {
            "versionCode": f"'{version_code}'",
            "versionName": f"'{version_name}'",
        },
    )
    _atomic_write_bytes(yml_path, text.encode("utf-8"))


def reconcile_layout_v1(decoded_dir: Path) -> str:
    layout_default = decoded_dir / "res" / "layout" / "activity_main.xml"
    layout_v1 = decoded_dir / "res" / "layout-v1" / "activity_main.xml"
    if not layout_v1.exists():
        return "no layout-v1 present"
    if layout_v1.is_symlink() or layout_default.is_symlink():
        raise RuntimeError("Refusing symlink layout XML file")
    v1_text = layout_v1.read_text(encoding="utf-8", errors="replace")
    def_text = layout_default.read_text(encoding="utf-8", errors="replace") if layout_default.exists() else ""
    if "cheatsheetWebView" in v1_text and "cheatsheetWebView" not in def_text:
        _atomic_write_bytes(layout_default, v1_text.encode("utf-8"))
        layout_v1.unlink()
        if layout_v1.parent.exists() and not any(layout_v1.parent.iterdir()):
            layout_v1.parent.rmdir()
        return "promoted layout-v1/activity_main.xml -> layout/activity_main.xml and removed layout-v1"
    if "cheatsheetWebView" in def_text:
        layout_v1.unlink()
        if layout_v1.parent.exists() and not any(layout_v1.parent.iterdir()):
            layout_v1.parent.rmdir()
        return "removed redundant layout-v1/activity_main.xml"
    return "kept layout-v1 (manual check recommended)"


def bundle_custom_assets(decoded_dir: Path, assets_dir: Path) -> dict[str, int]:
    """Safely copy allowlisted non-hidden web assets into assets/cheatsheets/ with caps."""
    if not assets_dir.is_dir() or assets_dir.is_symlink():
        raise RuntimeError(f"Invalid --assets-dir: {assets_dir}")
    assets_root = assets_dir.resolve()
    dest = decoded_dir / "assets" / "cheatsheets"
    dest.mkdir(parents=True, exist_ok=True)

    copied = 0
    total_bytes = 0
    skipped_hidden = 0
    skipped_ext = 0
    skipped_symlink = 0

    for src in sorted(assets_dir.rglob("*")):
        rel = src.relative_to(assets_dir)
        if any(part.startswith(".") or part in SKIP_ASSET_DIRS for part in rel.parts):
            if src.is_file() or src.is_symlink():
                skipped_hidden += 1
            continue
        if src.is_symlink():
            skipped_symlink += 1
            continue
        if not src.is_file():
            continue
        resolved = src.resolve()
        if not resolved.is_relative_to(assets_root):
            skipped_symlink += 1
            continue
        if src.suffix.lower() not in ALLOWED_ASSET_EXTS:
            skipped_ext += 1
            continue

        file_size = src.stat().st_size
        if copied >= MAX_ASSET_FILES:
            raise RuntimeError(f"Too many asset files (> {MAX_ASSET_FILES})")
        if total_bytes + file_size > MAX_ASSET_BYTES:
            raise RuntimeError(f"Custom assets exceed {MAX_ASSET_BYTES // (1024 * 1024)} MiB cap")

        out_file = dest / rel
        fd = open_regular_readonly(src)
        with os.fdopen(fd, "rb") as f_in:
            payload = f_in.read()
        _atomic_write_bytes(out_file, payload, mode=0o644)
        copied += 1
        total_bytes += len(payload)

    hub = dest / "00_Support_Triage_Master_Hub.html"
    idx = dest / "index.html"
    if hub.is_file() and (not idx.exists() or idx.stat().st_size < 1024):
        hub_bytes = hub.read_bytes()
        _atomic_write_bytes(idx, hub_bytes, mode=0o644)

    return {
        "copied": copied,
        "total_bytes": total_bytes,
        "skipped_hidden": skipped_hidden,
        "skipped_ext": skipped_ext,
        "skipped_symlink": skipped_symlink,
    }


def ensure_keystore(ks_path: Path, pass_file: Path, alias: str) -> None:
    if ks_path.is_symlink() or pass_file.is_symlink():
        raise RuntimeError("Refusing symlink keystore or password file")

    parent = ks_path.parent
    if parent.is_symlink():
        raise RuntimeError(f"Refusing symlink keystore parent directory: {parent}")

    if parent.resolve() == DEFAULT_BASE_DIR.resolve():
        ensure_private_dir(parent)
    elif not parent.exists():
        parent.mkdir(parents=True, exist_ok=True)
        try:
            os.chmod(parent, 0o700)
        except OSError:
            pass
    else:
        try:
            mode = stat.S_IMODE(parent.stat().st_mode)
            if mode & 0o077:
                print(
                    f" WARNING: Keystore parent dir {parent} is group/world accessible "
                    f"({oct(mode)}); left unchanged."
                )
        except OSError:
            pass

    if ks_path.exists() and pass_file.exists():
        if not ks_path.is_file() or not pass_file.is_file():
            raise RuntimeError("Keystore and password file must both be regular files")
        return
    if ks_path.exists() != pass_file.exists():
        raise RuntimeError(
            f"Incomplete keystore pair ({ks_path} / {pass_file}); "
            "pass a new --keystore path or restore the missing companion file."
        )

    password = secrets.token_urlsafe(24)
    stage_dir = Path(tempfile.mkdtemp(prefix=".tmp.ks.", dir=str(parent)))
    tmp_pw = stage_dir / "ks.pass"
    tmp_ks = stage_dir / "ks.p12"
    placed_pw = False
    placed_ks = False
    try:
        os.chmod(stage_dir, 0o700)
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
        fd = os.open(tmp_pw, flags, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(password + "\n")
            f.flush()
            os.fsync(f.fileno())

        run_cmd(
            [
                "keytool",
                "-genkeypair",
                "-v",
                "-storetype", "PKCS12",
                "-keystore", str(tmp_ks),
                "-alias", alias,
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-sigalg", "SHA256withRSA",
                "-validity", "10000",
                "-storepass:file", str(tmp_pw),
                "-keypass:file", str(tmp_pw),
                "-dname", "CN=Cheatsheets,O=Local",
            ]
        )
        os.chmod(tmp_ks, 0o600)
        os.replace(tmp_pw, pass_file)
        placed_pw = True
        os.replace(tmp_ks, ks_path)
        placed_ks = True
    except BaseException:
        if placed_pw and not placed_ks:
            pass_file.unlink(missing_ok=True)
        raise
    finally:
        shutil.rmtree(stage_dir, ignore_errors=True)


def verify_output_apk(apk_path: Path, *, has_native_libs: bool = False) -> None:
    with zipfile.ZipFile(apk_path, "r") as z:
        infos = z.infolist()
        bad_paths = [i.filename for i in infos if not is_safe_zip_member(i.filename, allow_dir=i.is_dir())]
        if bad_paths:
            raise RuntimeError(f"Output APK still contains unsafe paths: {bad_paths}")
        names = {i.filename for i in infos if not i.is_dir()}
        if "classes.dex" not in names:
            raise RuntimeError("Output APK is missing root classes.dex")
        for info in infos:
            if info.filename == "resources.arsc" and info.compress_type != zipfile.ZIP_STORED:
                raise RuntimeError("Output APK has compressed resources.arsc")
        if "assets/cheatsheets/index.html" not in names:
            print(" WARNING: Output APK does not contain assets/cheatsheets/index.html")
        else:
            idx_size = z.getinfo("assets/cheatsheets/index.html").file_size
            print(f" Output assets/cheatsheets/index.html size: {idx_size} bytes")
            if idx_size < 1024:
                print(" WARNING: Output assets/cheatsheets/index.html is under 1 KiB")

    run_cmd(["zipalign", "-c", "-v", "4", str(apk_path)])
    print(" zipalign 4-byte check: PASS")

    if has_native_libs:
        za16 = run_cmd(["zipalign", "-c", "-P", "16", "4", str(apk_path)], check=False)
        if za16.returncode == 0:
            print(" zipalign 16 KiB page check (.so): PASS")
        elif (
            "unknown option" in (za16.stdout + za16.stderr).lower()
            or "illegal option" in (za16.stdout + za16.stderr).lower()
        ):
            print(" INFO: Installed zipalign does not support -P 16 check (Android 15+/16+ 16 KiB page alignment)")
        else:
            print(" WARNING: Native .so libs failed 16 KiB page alignment (-P 16) for Android 15+/16+")

    sig_out = run_cmd(["apksigner", "verify", "--verbose", "--print-certs", str(apk_path)])
    sig_text = sanitize_terminal_text(sig_out.stdout.strip())
    print("\n--- apksigner verify ---")
    print(sig_text)
    for scheme in ("v2", "v3"):
        if not re.search(rf"Verified using {scheme} scheme.*:\s*true", sig_text, re.IGNORECASE):
            raise RuntimeError(f"Output APK did not verify under APK Signature Scheme {scheme}")
    if not re.search(r"Verified using v1 scheme.*:\s*true", sig_text, re.IGNORECASE):
        print(" WARNING: v1 (JAR) signature scheme did not report true")

    badg = run_cmd(["aapt", "dump", "badging", str(apk_path)])
    print("\n--- aapt dump badging (summary) ---")
    for line in sanitize_terminal_text(badg.stdout).splitlines():
        if line.startswith(
            ("package:", "sdkVersion:", "targetSdkVersion:", "application-label:", "application:", "launchable-activity:", "uses-permission:")
        ):
            print(" ", line)

    xmltree = run_cmd(["aapt", "dump", "xmltree", str(apk_path), "AndroidManifest.xml"], check=False)
    if xmltree.returncode == 0:
        xt = sanitize_terminal_text(xmltree.stdout)
        bad_flags = re.findall(
            r"android:(debuggable|allowBackup|usesCleartextTraffic)\([^)]*\)=\(type 0x12\)0xffffffff",
            xt,
            re.IGNORECASE,
        )
        if bad_flags:
            raise RuntimeError(f"Output manifest hardening check failed (true): {sorted(set(bad_flags))}")
        if "android.permission.WRITE_EXTERNAL_STORAGE" in xt:
            raise RuntimeError("Output manifest still contains WRITE_EXTERNAL_STORAGE")
        print(" Manifest hardening verification: PASS (debuggable/allowBackup/usesCleartextTraffic=false, no WRITE_EXTERNAL_STORAGE)")
    else:
        print(" WARNING: Could not run aapt dump xmltree for final manifest flag check")


def atomic_write_apk(src: Path, dst: Path) -> None:
    if dst.is_symlink():
        raise RuntimeError(f"Refusing to overwrite symlink output: {dst}")
    if dst.exists() and not dst.is_file():
        raise RuntimeError(f"Output path exists and is not a regular file: {dst}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".tmp.{dst.name}.", dir=str(dst.parent))
    tmp_dst = Path(tmp_name)
    try:
        with src.open("rb") as f_in, os.fdopen(fd, "wb") as f_out:
            shutil.copyfileobj(f_in, f_out, length=1024 * 1024)
            f_out.flush()
            os.fsync(f_out.fileno())
        try:
            os.chmod(tmp_dst, 0o644)
        except OSError:
            pass
        os.replace(tmp_dst, dst)
    except BaseException:
        tmp_dst.unlink(missing_ok=True)
        raise


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Repair and re-sign cheatsheets-signed.apk into cheatsheet-comp.apk")
    p.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="Source APK path")
    p.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Output APK path")
    p.add_argument("--assets-dir", type=Path, default=None, help="Optional directory of HTML cheat sheets to embed into assets/cheatsheets/")
    p.add_argument("--keystore", type=Path, default=DEFAULT_BASE_DIR / "cheatsheet-comp.jks", help="Signing keystore path")
    p.add_argument("--alias", default="cheatsheet_comp", help="Keystore key alias")
    p.add_argument("--min-sdk", type=int, default=24)
    p.add_argument("--target-sdk", type=int, default=34)
    p.add_argument("--version-code", type=int, default=1)
    p.add_argument("--version-name", default="1.0")
    p.add_argument("--skip-icon", action="store_true", help="Do not generate/add default launcher icon")
    p.add_argument("--dry-run", action="store_true", help="Inspect and sanitize APK only; do not rebuild or write output")
    return p.parse_args()


def _print_sanitization_summary(audit: dict[str, object], assets_dir: Path | None) -> None:
    print(f" Entries kept: {audit['entry_count']} | Stripped signatures: {len(audit['stripped_meta'])}")
    for norm in audit["normalized"]:
        print(f" Normalized: {norm}")
    if audit["dex_webview_markers"]:
        print(f" INFO: classes.dex references WebView APIs: {audit['dex_webview_markers']} (audit bundled HTML/JS)")
    if not audit["index_html_present"] and assets_dir is None:
        print(" WARNING: assets/cheatsheets/index.html is MISSING from the input APK.")
        print(" TIP: Pass --assets-dir /path/to/html-sheets to bundle your full offline suite.")
    elif audit["index_html_size"] < 1024 and assets_dir is None:
        print(
            f" WARNING: assets/cheatsheets/index.html is only {audit['index_html_size']} bytes!\n"
            " Preview:\n" + "-" * 40 + f"\n{audit['index_html_preview']}\n" + "-" * 40
        )
        print(" TIP: Pass --assets-dir /path/to/html-sheets to bundle your full offline suite.")


def main() -> int:
    args = parse_args()
    validate_build_args(args)
    check_dependencies(require_build_tools=not args.dry_run)

    print(f"[1/6] Input APK: {args.input}")
    if not args.input.is_file():
        print(f"ERROR: Input APK not found at {args.input}", file=sys.stderr)
        return 2
    print(f" Size: {args.input.stat().st_size} bytes | SHA-256: {sha256_file(args.input)}")

    if args.dry_run:
        with tempfile.TemporaryDirectory(prefix=".tmp.dryrun.") as td:
            clean_in = Path(td) / "clean-in.apk"
            print("[2/6] Sanitizing zip structure (dry-run; stripping META-INF sigs, fixing ../dex/classes.dex)...")
            audit = sanitize_apk_archive(args.input, clean_in)
            _print_sanitization_summary(audit, args.assets_dir)
            print("[DRY-RUN] Sanitization check passed. No work dir modified and no output APK written.")
        return 0

    ensure_private_dir(DEFAULT_BASE_DIR)
    reaped = reap_stale_tmp(DEFAULT_BASE_DIR)
    reaped_out = reap_stale_tmp(args.output.parent, prefix=f".tmp.{args.output.name}.")
    if reaped or reaped_out:
        print(f" Reaped {reaped} work-dir and {reaped_out} output-dir stale .tmp.* entries")

    work_dir = Path(tempfile.mkdtemp(prefix=".tmp.build.", dir=str(DEFAULT_BASE_DIR)))
    try:
        clean_in = work_dir / "clean-in.apk"
        print("[2/6] Sanitizing zip structure (stripping META-INF sigs, fixing ../dex/classes.dex)...")
        audit = sanitize_apk_archive(args.input, clean_in)
        _print_sanitization_summary(audit, args.assets_dir)

        decoded_dir = work_dir / "decoded"
        print("[3/6] Decoding resources & manifest with apktool (-s preserves classes.dex)...")
        run_cmd(["apktool", "d", "-s", "-f", str(clean_in), "-o", str(decoded_dir)])

        layout_msg = reconcile_layout_v1(decoded_dir)
        print(f" Layout check: {layout_msg}")

        set_icon = not args.skip_icon
        if set_icon:
            icon_msg = install_default_icons(decoded_dir)
            print(f" Icon check: {icon_msg}")

        manifest_report = patch_manifest(decoded_dir / "AndroidManifest.xml", set_icon=set_icon)
        print(f" Manifest package kept: {manifest_report['package']} (matches compiled classes.dex)")
        print(f" Removed permissions: {manifest_report['removed_permissions'] or 'none'}")
        if manifest_report["remaining_permissions"]:
            print(f" Remaining permissions (review!): {manifest_report['remaining_permissions']}")
        if manifest_report["network_security_config"]:
            print(
                f" WARNING: Manifest defines networkSecurityConfig={manifest_report['network_security_config']}; "
                "verify it does not permit cleartext traffic!"
            )
        if manifest_report["missing_exported_components"]:
            print(
                " WARNING: Components with intent-filter missing android:exported "
                f"(API 31+ install failure risk): {manifest_report['missing_exported_components']}"
            )
        print(
            f" Launcher exported: {manifest_report['exported_main_activity']} "
            f"({manifest_report['exported_launchers'] or 'none'}) | Icon: {manifest_report['icon_set'] or 'unchanged'}"
        )

        patch_apktool_yml(
            decoded_dir / "apktool.yml",
            min_sdk=args.min_sdk,
            target_sdk=args.target_sdk,
            version_code=args.version_code,
            version_name=args.version_name,
        )
        print(f" Set minSdk={args.min_sdk}, targetSdk={args.target_sdk}, version={args.version_name} ({args.version_code})")

        if args.assets_dir is not None:
            asset_report = bundle_custom_assets(decoded_dir, args.assets_dir)
            print(
                f" Bundled {asset_report['copied']} file(s) ({asset_report['total_bytes']} bytes) "
                f"from {args.assets_dir} into assets/cheatsheets/ "
                f"(skipped: {asset_report['skipped_hidden']} hidden/ignored, "
                f"{asset_report['skipped_ext']} disallowed ext, "
                f"{asset_report['skipped_symlink']} symlinks)"
            )

        rebuilt = work_dir / "rebuilt.apk"
        aligned = work_dir / "aligned.apk"
        signed = work_dir / "cheatsheet-comp.apk"

        print("[4/6] Rebuilding and zipaligning APK...")
        run_cmd(["apktool", "b", str(decoded_dir), "-o", str(rebuilt)])
        run_cmd(["zipalign", "-p", "4", str(rebuilt), str(aligned)])

        print("[5/6] Signing APK (v1 + v2 + v3)...")
        pass_file = args.keystore.with_name(args.keystore.name + ".pass")
        ensure_keystore(args.keystore, pass_file, args.alias)
        run_cmd(
            [
                "apksigner", "sign",
                "--ks", str(args.keystore),
                "--ks-key-alias", args.alias,
                "--ks-pass", f"file:{pass_file}",
                "--key-pass", f"file:{pass_file}",
                "--v1-signing-enabled", "true",
                "--v2-signing-enabled", "true",
                "--v3-signing-enabled", "true",
                "--out", str(signed),
                str(aligned),
            ]
        )

        print("[6/6] Verifying output APK and atomically writing destination...")
        verify_output_apk(signed, has_native_libs=bool(audit["has_native_libs"]))
        atomic_write_apk(signed, args.output)
        print(f"\nSUCCESS: Wrote {args.output} ({args.output.stat().st_size} bytes)")
        print(f" SHA-256: {sha256_file(args.output)}")
        print(f" Keystore retained at {args.keystore} (mode 0600) for future updates.")
        return 0
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"FAILED: {sanitize_terminal_text(str(exc))}", file=sys.stderr)
        raise SystemExit(1)
