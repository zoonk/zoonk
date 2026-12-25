#!/bin/sh
# Names the Xcode a saved build came from: the hash of what `xcodebuild -version` prints. It comes
# from Xcode's own version file, since starting xcodebuild takes a fresh CI runner 5 to 12 seconds.
set -eu

plist="$(xcode-select -p)/../version.plist"

printf 'Xcode %s\nBuild version %s\n' \
  "$(plutil -extract CFBundleShortVersionString raw "$plist")" \
  "$(plutil -extract ProductBuildVersion raw "$plist")" |
  shasum -a 256 | cut -d ' ' -f 1
