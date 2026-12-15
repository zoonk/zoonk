#!/bin/sh
# `sentry-cocoa` downloads seven xcframeworks (about 3 GB), but the app builds Sentry from source
# (`SentrySPM`), so CI drops them before caching the packages. Resolving later doesn't download
# them again.
set -eu

rm -rf "${1:?Swift packages directory required}/artifacts/sentry-cocoa"
