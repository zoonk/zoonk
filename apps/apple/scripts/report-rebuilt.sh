#!/bin/sh
# Writes to the job summary how much of the restored build this job compiled again, which
# `xcodebuild -quiet` never prints. A small change that compiles everything means the restored build
# was not reused (setup.md, "CI build reuse").
set -eu

restored_at=$1
objects="$(dirname "$0")/../DerivedData/Make/Build/Intermediates.noindex"
[ -d "$objects" ] && [ -f "$restored_at" ] || exit 0
cd "$objects"

all=$(find . -name '*.o' | wc -l | tr -d ' ')
again=$(find . -name '*.o' -newer "$restored_at" | cut -d/ -f2 | sed 's/\.build$//' | sort | uniq -c |
  sort -rn | awk '{ printf "%s%s %s", separator, $2, $1; separator = ", " }')

count=$(find . -name '*.o' -newer "$restored_at" | wc -l | tr -d ' ')
line="Rebuilt $count of $all object files${again:+ ($again)}."

echo "$line"
echo "$line" >>"$GITHUB_STEP_SUMMARY"
