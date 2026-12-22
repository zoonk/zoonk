#!/bin/sh
# Puts the store certificate and profile where xcodebuild finds them, in a keychain of their own, and prints the
# profile's UUID. `remove` takes them off the machine again.
set -eu

keychain="$RUNNER_TEMP/zoonk-store.keychain-db"
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
profile="$profiles/zoonk-store.mobileprovision"

if [ "${1:-}" = remove ]; then
  rm -f "$profile"
  if [ -e "$keychain" ]; then security delete-keychain "$keychain"; fi
  exit 0
fi

umask 077
certificate="$(mktemp "$RUNNER_TEMP/certificate.XXXXXX")"
trap 'rm -f "$certificate"' EXIT
printf '%s' "$APPLE_CERTIFICATE_P12" | base64 --decode > "$certificate"
mkdir -p "$profiles"
printf '%s' "$APPLE_PROVISIONING_PROFILE" | base64 --decode > "$profile"

# A keychain locks itself after five minutes unless told otherwise, and the archive takes longer.
password="$(uuidgen)"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 10800 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$certificate" -f pkcs12 -k "$keychain" -P "$APPLE_CERTIFICATE_PASSWORD" -T /usr/bin/codesign >&2
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" > /dev/null
security list-keychains -d user -s "$keychain" login.keychain

security cms -D -i "$profile" | plutil -extract UUID raw -
