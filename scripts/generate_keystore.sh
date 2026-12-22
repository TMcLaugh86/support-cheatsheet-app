#!/usr/bin/env bash
set -euo pipefail

# Generates a persistent personal Android signing keystore (0600) so future APK updates
# install cleanly over older versions on your Pixel 6 Pro without uninstalling.

KEY_DIR="${HOME}/.local/share/support-cheatsheet-keys"
KS_PATH="${KEY_DIR}/support-cheatsheet.jks"
ALIAS="supportcheatsheet"

if [ -L "$KEY_DIR" ] || [ -L "$KS_PATH" ]; then
  echo "ERROR: Refusing symlink path." >&2
  exit 1
fi

mkdir -p "$KEY_DIR"
chmod 700 "$KEY_DIR"

if [ -f "$KS_PATH" ]; then
  echo "Keystore already exists at: $KS_PATH"
  echo "Delete or back it up manually before regenerating."
  exit 0
fi

if ! command -v keytool >/dev/null 2>&1; then
  echo "ERROR: keytool not found. Install with: sudo apt install -y openjdk-17-jdk-headless" >&2
  exit 1
fi

read -rsp "Enter new keystore password (min 12 chars): " KS_PASS
echo ""
if [ "${#KS_PASS}" -lt 12 ]; then
  echo "ERROR: Password must be at least 12 characters." >&2
  exit 1
fi

keytool -genkeypair -v   -keystore "$KS_PATH"   -alias "$ALIAS"   -keyalg RSA -keysize 2048 -validity 10000   -storepass "$KS_PASS" -keypass "$KS_PASS"   -dname "CN=Support Cheatsheet, OU=Personal, O=T.McL, L=Lancashire, C=GB"

chmod 600 "$KS_PATH"
echo ""
echo "Keystore created securely at: $KS_PATH (mode 0600)"
echo "To use with GitHub Actions secrets, run:"
echo "  base64 -w0 "$KS_PATH""
echo "Add these 4 repository secrets in GitHub -> Settings -> Secrets -> Actions:"
echo "  SIGNING_KEYSTORE_B64, SIGNING_KEYSTORE_PASSWORD, SIGNING_KEY_ALIAS=${ALIAS}, SIGNING_KEY_PASSWORD"
