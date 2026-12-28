#!/bin/sh
# Names the Xcode a saved build came from: the hash of what `xcodebuild -version` prints. It comes
# from Xcode's own version file, since starting xcodebuild is slow on a fresh CI runner.
set -eu

plist="$(xcode-select -p)/../version.plist"

printf 'Xcode %s\nBuild version %s\n' \
  "$(plutil -extract CFBundleShortVersionString raw "$plist")" \
  "$(plutil -extract ProductBuildVersion raw "$plist")" |
  shasum -a 256 | cut -d ' ' -f 1
