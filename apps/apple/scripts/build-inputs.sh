#!/bin/sh
# Names everything in the repository the app is built from: the hash of those files as committed. Two commits that print
# the same name build the same app, so a release ships the one main compiled for it. A file the build reads that's
# missing here would let a release ship an older version of it. Main compiles on a push that changes one, so apple.yml's
# `on.push.paths` lists them too.
set -eu
cd "$(git rev-parse --show-toplevel)"

git ls-tree -r HEAD -- apps packages pnpm-lock.yaml pnpm-workspace.yaml |
  grep -E '	(apps/apple/|apps/api/contract/|packages/i18n/|(apps|packages)/[^/]+/messages/|packages/utils/src/locale\.ts$|pnpm-)' |
  shasum -a 256 | cut -d ' ' -f 1
