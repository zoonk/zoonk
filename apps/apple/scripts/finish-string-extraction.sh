#!/bin/sh
# Records the Swift inputs a Debug build extracted its strings from, once the build is done
# (`stamp-string-extraction.sh`).
set -eu
[ "$CONFIGURATION" = "Debug" ] || exit 0
sh "$SRCROOT/scripts/stamp-string-extraction.sh" finish
