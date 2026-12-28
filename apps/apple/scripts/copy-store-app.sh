#!/bin/sh
# The one step of StorePackage.xcodeproj: puts the app `make store-app` compiled where Xcode signs and archives it.
# Xcode writes Info.plist itself, from the app's own.
set -eu

app="$TARGET_BUILD_DIR/$WRAPPER_NAME"
rsync -a --exclude /Info.plist "$STORE_APP/" "$app/"

[ -n "${EXPANDED_CODE_SIGN_IDENTITY:-}" ] || exit 0

# What the app's own project signs before the app itself: each framework it embeds and each package's resources.
for part in "$app"/Frameworks/*.framework "$app"/*.bundle; do
  codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" --preserve-metadata=identifier,entitlements,flags \
    --generate-entitlement-der --strip-disallowed-xattrs "$part"
done
