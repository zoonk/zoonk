#!/bin/sh
# Archives the app `make store-app` compiled as one release's, compiling nothing:
# archive-app.sh <folder with Zoonk.app and its dSYM> <archive> <version> <build> [signing settings].
# The app's own project can't do this: Xcode's archive action compiles every file again, even on top of a finished build.
set -eu

compiled="$1"
archive="$2"
version="$3"
build="$4"
shift 4

stage="$(dirname "$archive")/StorePackage"
rm -rf "$archive" "$stage"
mkdir -p "$stage"
cp -Rc "$compiled/Zoonk.app" "$compiled/Zoonk.app.dSYM" "$stage"

# Xcode writes the version in the app, in each Swift package's resources and in the debug symbols. `make store-app` left
# build 0 in all of them, which nothing else in the app has.
find "$stage" -name Info.plist | while read -r plist; do
  [ "$(plutil -extract CFBundleVersion raw "$plist" 2> /dev/null)" = 0 ] || continue
  plutil -replace CFBundleShortVersionString -string "$version" "$plist"
  plutil -replace CFBundleVersion -string "$build" "$plist"
done

xcodebuild -quiet -project StorePackage.xcodeproj -scheme Zoonk -destination "generic/platform=iOS" \
  -derivedDataPath "$stage/DerivedData" -archivePath "$archive" STORE_APP="$PWD/$stage/Zoonk.app" "$@" archive

mkdir -p "$archive/dSYMs"
cp -Rc "$stage/Zoonk.app.dSYM" "$archive/dSYMs"

app="$archive/Products/Applications/Zoonk.app"

if [ "$(plutil -extract CFBundleVersion raw "$app/Info.plist")" != "$build" ]; then
  echo "error: this app isn't one \`make store-app\` compiled, so its version stayed what it was." >&2
  exit 1
fi

if [ "$(dwarfdump --uuid "$app/Zoonk" | cut -d ' ' -f 2)" != "$(dwarfdump --uuid "$stage/Zoonk.app.dSYM" | cut -d ' ' -f 2)" ]; then
  echo "error: the debug symbols are another build's, so Sentry couldn't read this one's crashes." >&2
  exit 1
fi

if size -m "$app/Zoonk" | grep -q __LLVM_COV; then
  echo "error: this app counts test coverage as it runs, which makes it larger and slower." >&2
  exit 1
fi
