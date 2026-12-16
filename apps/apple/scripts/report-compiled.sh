#!/bin/sh
set -eu

restored_at=$1
intermediates="$(dirname "$0")/../DerivedData/Make/Build/Intermediates.noindex"
[ -d "$intermediates" ] && [ -f "$restored_at" ] || exit 0
cd "$intermediates"

# Compiling a Swift file rewrites its `.swiftdeps`, while its object file stays as it was when the
# new one would be identical. A C file has only the object file.
compiled() {
  find . -name '*.swiftdeps' -newer "$restored_at"
  find . -name '*.o' -newer "$restored_at" | while read -r object; do
    [ -f "${object%.o}.swiftdeps" ] || echo "$object"
  done
}

by_package=$(compiled | cut -d/ -f2 | sed 's/\.build$//' | sort | uniq -c | sort -rn |
  awk '{ printf "%s%s %s", separator, $2, $1; separator = ", " }')
line="Files Xcode compiled on top of the restored build: $(compiled | wc -l | tr -d ' ')${by_package:+ ($by_package)}."

echo "$line"
echo "$line" >>"$GITHUB_STEP_SUMMARY"
