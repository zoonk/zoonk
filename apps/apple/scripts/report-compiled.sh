#!/bin/sh
# Writes to the job summary how many files this job compiled on top of the restored build, which
# `xcodebuild -quiet` never prints. A small change that compiles everything means the restored build
# was not reused (setup.md, "CI build reuse").
set -eu

restored_at=$1
intermediates="$(dirname "$0")/../DerivedData/Make/Build/Intermediates.noindex"
[ -d "$intermediates" ] && [ -f "$restored_at" ] || exit 0
cd "$intermediates"

# Compiling a Swift file rewrites its `.swiftdeps`, while its object file stays as it was when the
# new one would be identical. A C file has only the object file.
outputs() {
  find . -name '*.swiftdeps' "$@"
  find . -name '*.o' "$@" | while read -r object; do
    [ -f "${object%.o}.swiftdeps" ] || echo "$object"
  done
}

all=$(outputs | wc -l | tr -d ' ')
count=$(outputs -newer "$restored_at" | wc -l | tr -d ' ')
by_package=$(outputs -newer "$restored_at" | cut -d/ -f2 | sed 's/\.build$//' | sort | uniq -c |
  sort -rn | awk '{ printf "%s%s %s", separator, $2, $1; separator = ", " }')
line="Compiled $count of $all files${by_package:+ ($by_package)}."

echo "$line"
echo "$line" >>"$GITHUB_STEP_SUMMARY"
