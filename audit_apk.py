#!/usr/bin/env python3
"""Read-only binary, alignment, manifest, and signing audit for Android APKs."""

from __future__ import annotations

import argparse
import re
import shutil
import struct
import subprocess
import sys
import zipfile
from pathlib import Path

APK_SIG_MAGIC = b"APK Sig Block 42"
SIG_BLOCK_IDS = {
    0x7109871A: "v2",
    0xF05368C0: "v3",
    0x1B93AD61: "v3.1",
}
MAX_SIG_BLOCK_BYTES = 16 * 1024 * 1024


def run_cmd(cmd: list[str], timeout: int = 15) -> tuple[int | None, str, str]:
    try:
        proc = subprocess.run(
            cmd,
            shell=False,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        return proc.returncode, proc.stdout, proc.stderr
    except subprocess.TimeoutExpired:
        return None, "", f"timeout after {timeout}s"
    except OSError as exc:
        return None, "", str(exc)


def local_data_offset(fh, info: zipfile.ZipInfo) -> int | None:
    """Read actual local file header lengths (zipalign pads the local header)."""
    fh.seek(info.header_offset)
    if fh.read(4) != b"PK\x03\x04":
        return None
    fh.seek(info.header_offset + 26)
    meta = fh.read(4)
    if len(meta) != 4:
        return None
    fname_len, extra_len = struct.unpack("<HH", meta)
    return info.header_offset + 30 + fname_len + extra_len


def inspect_apk_sig_block(apk_path: Path) -> set[str]:
    """Detect APK Signature Scheme v2/v3/v3.1 blocks before Central Directory."""
    file_size = apk_path.stat().st_size
    with apk_path.open("rb") as fh:
        tail_len = min(file_size, 65557)
        fh.seek(file_size - tail_len)
        tail = fh.read(tail_len)

        eocd_pos = -1
        cursor = len(tail)
        while True:
            idx = tail.rfind(b"PK\x05\x06", 0, cursor)
            if idx == -1:
                break
            if idx + 22 <= len(tail):
                comment_len = struct.unpack_from("<H", tail, idx + 20)[0]
                if idx + 22 + comment_len == len(tail):
                    eocd_pos = idx
                    break
            cursor = idx

        if eocd_pos == -1:
            return {"NO_EOCD"}

        cd_offset = struct.unpack_from("<I", tail, eocd_pos + 16)[0]
        if cd_offset < 32 or cd_offset > file_size:
            return set()

        fh.seek(cd_offset - 24)
        footer = fh.read(24)
        if len(footer) != 24:
            return set()

        footer_size, magic = struct.unpack("<Q16s", footer)
        if magic != APK_SIG_MAGIC:
            return set()

        block_start = cd_offset - footer_size - 8
        if footer_size < 24 or block_start < 0:
            return {"MALFORMED_SIG_BLOCK"}

        fh.seek(block_start)
        header = fh.read(8)
        if len(header) != 8 or struct.unpack("<Q", header)[0] != footer_size:
            return {"MALFORMED_SIG_BLOCK_SIZE"}

        payload_end = cd_offset - 24
        payload_len = payload_end - (block_start + 8)
        if payload_len < 0 or payload_len > MAX_SIG_BLOCK_BYTES:
            return {"SIG_BLOCK_OUT_OF_RANGE"}

        payload = fh.read(payload_len)
        schemes: set[str] = set()
        offset = 0
        while offset + 12 <= len(payload):
            pair_len = struct.unpack_from("<Q", payload, offset)[0]
            if pair_len < 4 or offset + 8 + pair_len > len(payload):
                schemes.add("MALFORMED_SIG_ENTRY")
                break
            block_id = struct.unpack_from("<I", payload, offset + 8)[0]
            if block_id in SIG_BLOCK_IDS:
                schemes.add(SIG_BLOCK_IDS[block_id])
            offset += 8 + pair_len
        return schemes


def audit(apk: Path) -> int:
    fails = 0
    warns = 0

    def flag(level: str, msg: str) -> None:
        nonlocal fails, warns
        print(f"[{level}] {msg}")
        if level == "FAIL":
            fails += 1
        elif level == "WARN":
            warns += 1

    print(f"=== Auditing: {apk} ===")
    if apk.is_symlink():
        flag("FAIL", "Target is a symlink; point directly to the real .apk file.")
        return 2
    if not apk.is_file():
        flag("FAIL", "File not found or not a regular file.")
        return 2

    size = apk.stat().st_size
    if size == 0:
        flag("FAIL", "File is 0 bytes.")
        return 2
    print(f"[INFO] Size: {size:,} bytes")

    with apk.open("rb") as fh:
        if fh.read(4) != b"PK\x03\x04":
            flag("FAIL", "Not a valid ZIP/APK archive (bad PK header / truncated).")
            return 2

    # 1. ZIP integrity, manifest, dex, resources, alignment, assets, ABIs
    try:
        with zipfile.ZipFile(apk, "r") as zf, apk.open("rb") as raw_fh:
            bad_entry = zf.testzip()
            if bad_entry is not None:
                flag("FAIL", f"ZIP CRC corruption at entry: {bad_entry}")
            else:
                print("[PASS] ZIP CRC integrity OK.")

            names = zf.namelist()
            name_set = set(names)

            if "BundleConfig.pb" in name_set or "base/manifest/AndroidManifest.xml" in name_set:
                flag("FAIL", "File is an Android App Bundle (AAB), not an installable APK.")
            elif "AndroidManifest.xml" not in name_set:
                flag("FAIL", "Missing root AndroidManifest.xml.")
            else:
                print("[PASS] Root AndroidManifest.xml present.")

            root_dex = sorted(n for n in names if re.fullmatch(r"classes\d*\.dex", n))
            nested_dex = sorted(n for n in names if n.endswith(".dex") and n not in root_dex)
            if not root_dex:
                flag("FAIL", "No root classes.dex found (d8 step missed or misplaced).")
            else:
                print(f"[PASS] DEX files at root: {', '.join(root_dex)}")
            if nested_dex:
                flag("WARN", f"Nested .dex entries found (ignored by ART): {', '.join(nested_dex[:5])}")

            if "resources.arsc" in name_set:
                arsc = zf.getinfo("resources.arsc")
                if arsc.compress_type != zipfile.ZIP_STORED:
                    flag("FAIL", "resources.arsc is COMPRESSED (Android 11+ requires Stored).")
                else:
                    offset = local_data_offset(raw_fh, arsc)
                    if offset is None or offset % 4 != 0:
                        flag("FAIL", f"resources.arsc offset {offset} is NOT 4-byte aligned.")
                    else:
                        print(f"[PASS] resources.arsc is Stored and 4-byte aligned (offset {offset}).")
            else:
                flag("WARN", "No resources.arsc present (only valid if APK has zero compiled resources).")

            v1_sigs = sorted(
                n for n in names
                if n.startswith("META-INF/") and re.search(r"\.(RSA|DSA|EC|SF)$", n, re.IGNORECASE)
            )
            schemes = inspect_apk_sig_block(apk)
            print(f"[INFO] v1 JAR entries: {', '.join(v1_sigs) if v1_sigs else 'none'}")
            print(f"[INFO] APK Sig Block schemes: {', '.join(sorted(schemes)) if schemes else 'none'}")
            if not v1_sigs and not (schemes & {"v2", "v3", "v3.1"}):
                flag("FAIL", "No v1, v2, or v3 signature detected.")
            elif not (schemes & {"v2", "v3", "v3.1"}):
                flag("WARN", "Only v1 signature found; Android 11+ requires v2/v3 when targetSdk >= 30.")

            so_files = [n for n in names if n.startswith("lib/") and n.endswith(".so")]
            if so_files:
                abis = sorted({n.split("/", 2)[1] for n in so_files if n.count("/") >= 2})
                print(f"[INFO] Native ABIs: {', '.join(abis)}")
                if "arm64-v8a" not in abis:
                    flag("FAIL", "Native .so libraries present, but arm64-v8a is missing (needed on Pixel 6 Pro).")
                for so_name in so_files:
                    so_info = zf.getinfo(so_name)
                    if so_info.compress_type == zipfile.ZIP_STORED:
                        off = local_data_offset(raw_fh, so_info)
                        if off is None or off % 16384 != 0:
                            flag("WARN", f"Uncompressed .so not 16 KB aligned (offset {off}): {so_name}")

            web_assets = sorted(
                n for n in names
                if n.startswith("assets/") and not n.endswith("/")
                and re.search(r"\.(html?|js|css|json)$", n, re.IGNORECASE)
            )
            if web_assets:
                print(f"[INFO] Web assets ({len(web_assets)}): {', '.join(web_assets[:10])}")
                if "assets/index.html" not in name_set:
                    flag("WARN", "Web assets exist, but assets/index.html is missing at top level (check WebView URL).")
    except (zipfile.BadZipFile, OSError) as exc:
        flag("FAIL", f"Failed reading archive: {exc}")
        return 2

    # 2. Optional Android CLI checks (aapt2 / aapt, zipalign, SDK apksigner)
    target_sdk: int | None = None
    aapt2 = shutil.which("aapt2")
    aapt = shutil.which("aapt")
    if aapt2 or aapt:
        tool = aapt2 or aapt
        rc, out, err = run_cmd([tool, "dump", "badging", str(apk)])
        if rc != 0:
            flag("FAIL", f"{Path(tool).name} dump badging failed: {(err or out).strip()[:200]}")
        else:
            pkg_m = re.search(r"package: name='([^']+)'", out)
            min_m = re.search(r"sdkVersion:'(\d+)'", out)
            tgt_m = re.search(r"targetSdkVersion:'(\d+)'", out)
            act_m = re.search(r"launchable-activity: name='([^']+)'", out)
            perms = re.findall(r"uses-permission: name='([^']+)'", out)
            print(f"[INFO] Package: {pkg_m.group(1) if pkg_m else 'MISSING'}")
            print(f"[INFO] minSdk: {min_m.group(1) if min_m else 'unset'} | targetSdk: {tgt_m.group(1) if tgt_m else 'unset'}")
            print(f"[INFO] Launchable activity: {act_m.group(1) if act_m else 'MISSING'}")
            print(f"[INFO] Permissions: {', '.join(perms) if perms else 'none'}")
            if not act_m:
                flag("WARN", "No launchable-activity found (missing MAIN/LAUNCHER intent-filter?).")
            if tgt_m:
                target_sdk = int(tgt_m.group(1))
                if target_sdk < 24:
                    flag("FAIL", f"targetSdkVersion {target_sdk} < 24 (blocked on Android 15-17).")
                if target_sdk >= 30 and not (schemes & {"v2", "v3", "v3.1"}):
                    flag("FAIL", f"targetSdkVersion {target_sdk} >= 30 without v2/v3 signing block.")

        tree_cmd = (
            [aapt2, "dump", "xmltree", str(apk), "--file", "AndroidManifest.xml"]
            if aapt2
            else [aapt, "dump", "xmltree", str(apk), "AndroidManifest.xml"]
        )
        rc, out, err = run_cmd(tree_cmd)
        if rc == 0:
            has_intent = "intent-filter" in out
            has_exported = "android:exported" in out
            if target_sdk and target_sdk >= 31 and has_intent and not has_exported:
                flag("FAIL", "targetSdk >= 31 with intent-filter but no android:exported attribute.")
            hits = [
                ln.strip() for ln in out.splitlines()
                if any(k in ln for k in ("activity", "exported", "MAIN", "LAUNCHER", "Cleartext"))
            ]
            print("[INFO] Manifest snippet:")
            for line in hits[:20]:
                print(f"       {line}")
        else:
            flag("WARN", f"xmltree failed: {(err or out).strip()[:160]}")
    else:
        print("[INFO] aapt2/aapt not in PATH; skipped manifest badging dump.")

    zipalign = shutil.which("zipalign")
    if zipalign:
        rc, out, err = run_cmd([zipalign, "-c", "-P", "16", "-v", "4", str(apk)])
        combined = f"{out}\n{err}"
        if rc != 0 and re.search(r"invalid option|unknown option", combined, re.IGNORECASE):
            rc, out, err = run_cmd([zipalign, "-c", "-v", "4", str(apk)])
            combined = f"{out}\n{err}"
        if rc == 0:
            print("[PASS] zipalign verification passed.")
        else:
            flag("FAIL", "zipalign verification failed (must run BEFORE apksigner).")
            for line in [l for l in combined.splitlines() if "FAILED" in l or "BAD" in l][:10]:
                print(f"       {line}")
    else:
        print("[INFO] zipalign not in PATH; ran pure-Python offset checks above instead.")

    apksigner = shutil.which("apksigner")
    if apksigner:
        v_rc, v_out, _ = run_cmd([apksigner, "version"])
        if v_rc == 0 and re.match(r"^\d+(\.\d+)+$", v_out.strip()):
            rc, out, err = run_cmd([apksigner, "verify", "--verbose", "--print-certs", str(apk)])
            if rc == 0:
                print("[PASS] Android SDK apksigner verify succeeded.")
                for line in out.splitlines()[:12]:
                    print(f"       {line}")
            else:
                flag("FAIL", f"apksigner verify failed: {(err or out).strip()[:300]}")
        else:
            print(
                "[INFO] Installed 'apksigner' is not Android Build-Tools apksigner "
                "(likely Termux lightweight apksigner, which has no 'verify' subcommand)."
            )
    else:
        print("[INFO] apksigner not in PATH; skipped cryptographic verify.")

    print(f"=== Summary: {fails} FAIL, {warns} WARN ===")
    return 1 if fails else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only Android APK audit tool.")
    parser.add_argument("apk", type=Path, help="Path to the .apk file to audit")
    args = parser.parse_args()
    return audit(args.apk)


if __name__ == "__main__":
    sys.exit(main())
