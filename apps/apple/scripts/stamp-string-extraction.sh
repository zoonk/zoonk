#!/bin/sh
# Each app's strings come from its own folder and the one both compile. Xcode names the target it builds.
set -eu

app="${TARGET_NAME:-Zoonk}"

source_digests() {
  digests=$(find "$app" ZoonkShared -type f -name '*.swift' -exec shasum -a 256 {} +)
  printf '%s\n' "$digests" | LC_ALL=C sort
}

if [ "${1:-}" = inputs ]; then
  app="$2"
  source_digests
  exit 0
fi

[ "$CONFIGURATION" = Debug ] || exit 0
cd "$SRCROOT"
name=zoonk-strings-inputs.sha256
pending="$TARGET_TEMP_DIR/$name.pending"

if [ "${1:-}" = finish ]; then
  current=$(source_digests)
  if [ "$current" = "$(cat "$pending")" ]; then
    for arch in $ARCHS; do
      directory="$TARGET_TEMP_DIR/Objects-normal/$arch"
      if [ -d "$directory" ]; then
        cp "$pending" "$directory/$name.pending"
        mv -f "$directory/$name.pending" "$directory/$name"
      fi
    done
  fi
  rm -f "$pending"
else
  for directory in "$TARGET_TEMP_DIR"/Objects-normal/*; do
    rm -f "$directory/$name"
  done
  source_digests >"$pending"
fi
