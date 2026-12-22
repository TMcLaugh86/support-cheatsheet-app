#!/usr/bin/env bash
set -euo pipefail

# Zero-cost local APK build script for Ubuntu 26.04 (without Android Studio).
# Requires: openjdk-17-jdk-headless, android-sdk commandlinetools (platform-35 & build-tools;35.0.0), gradle 8.10.2.

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
OUT_DIR="${PROJECT_DIR}/dist"
KS_PATH="${HOME}/.local/share/support-cheatsheet-keys/support-cheatsheet.jks"

if [ ! -d "${ANDROID_HOME:-}" ]; then
  echo "ERROR: ANDROID_HOME is not set. Use GitHub Actions (.github/workflows/build-apk.yml) for a zero-install cloud build," >&2
  echo "or install Android command-line tools and export ANDROID_HOME="\$HOME/Android/Sdk"." >&2
  exit 1
fi

for cmd in java gradle; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: Missing required tool: $cmd" >&2
    exit 1
  fi
done

mkdir -p "$OUT_DIR"

if [ -f "$KS_PATH" ]; then
  if [ -L "$KS_PATH" ]; then
    echo "ERROR: Refusing symlink keystore: $KS_PATH" >&2
    exit 1
  fi
  read -rsp "Enter keystore password for ${KS_PATH}: " KS_PASS
  echo ""
  export KEYSTORE_FILE="$KS_PATH"
  export KEYSTORE_PASSWORD="$KS_PASS"
  export KEY_ALIAS="supportcheatsheet"
  export KEY_PASSWORD="$KS_PASS"
fi

cd "$PROJECT_DIR"
nice -n 10 gradle --no-daemon assembleRelease

APK_SRC="app/build/outputs/apk/release/app-release.apk"
if [ ! -f "$APK_SRC" ]; then
  APK_SRC="app/build/outputs/apk/release/app-release-unsigned.apk"
fi

TMP_OUT="${OUT_DIR}/.tmp.support-cheatsheet.apk.$$"
FINAL_OUT="${OUT_DIR}/support-cheatsheet-v1.1.0.apk"
cp "$APK_SRC" "$TMP_OUT"
sync "$TMP_OUT" 2>/dev/null || true
mv -f "$TMP_OUT" "$FINAL_OUT"

APKSIGNER="$(find "${ANDROID_HOME}/build-tools" -name apksigner -type f | sort -V | tail -n 1 || true)"
if [ -n "$APKSIGNER" ] && [ -f "$KS_PATH" ]; then
  "$APKSIGNER" verify --print-certs "$FINAL_OUT"
fi

sha256sum "$FINAL_OUT"
echo "Built APK ready for Pixel 6 Pro: $FINAL_OUT"
