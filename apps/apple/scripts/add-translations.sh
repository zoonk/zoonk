#!/bin/sh
# The app's String Catalogs hold only English. This adds the other languages' tables to the built app, before Xcode
# signs it, from the translations every app shares (packages/i18n).
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$script_dir/find-node.sh"

node_bin="$(find_node || true)"

if [ -z "$node_bin" ]; then
  echo "error: Node.js not found, so the app can't be translated."
  exit 1
fi

exec "$node_bin" "$script_dir/add-translations.mts"
