#!/bin/sh
# Xcode runs this only when archiving: a build that can ship reads the API contract production serves.
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$script_dir/find-node.sh"

node_bin="$(find_node || true)"

if [ -z "$node_bin" ]; then
  echo "error: Node.js not found, so this archive can't check it reads the API contract production serves."
  exit 1
fi

cd "$script_dir/../../.."
"$node_bin" scripts/deploy/served-contract.mts apps/apple/ZoonkAPI/Sources/ZoonkAPI/openapi.json
