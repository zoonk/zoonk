#!/bin/sh
set -eu

# CLI wrappers (Makefile, run-simulator.mts, with-simulator.mts) already synced the client.
[ "${ZOONK_API_CLIENT_READY:-}" = 1 ] && exit 0

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$script_dir/find-node.sh"

node_bin="$(find_node || true)"

if [ -z "$node_bin" ]; then
  echo "error: Node.js not found. Run \`make -C apps/apple api-client\` from a terminal." >&2
  exit 1
fi

exec "$node_bin" "$script_dir/api-client.mts"
