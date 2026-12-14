#!/bin/sh
set -eu

# CLI wrappers (Makefile, run-simulator.mts, with-simulator.mts) already synced the client.
[ "${ZOONK_API_CLIENT_READY:-}" = 1 ] && exit 0

# Xcode GUI launches scheme scripts with a minimal PATH that omits Homebrew and pnpm-managed Node.
PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

find_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi

  for candidate in \
    "$HOME/Library/Caches/pnpm/nodejs"/*/bin/node \
    "$HOME/.local/share/pnpm/nodejs"/*/bin/node \
    "$HOME/.local/share/mise/shims/node" \
    "$HOME/.volta/bin/node" \
    "$HOME/.nvm/versions/node"/*/bin/node; do
    if [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done

  return 1
}

node_bin="$(find_node || true)"

if [ -z "$node_bin" ]; then
  echo "error: Node.js not found. Run \`make -C apps/apple api-client\` from a terminal." >&2
  exit 1
fi

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
exec "$node_bin" "$script_dir/api-client.mts"
