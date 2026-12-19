# Sourced by Xcode's scripts. Xcode GUI launches scripts with a minimal PATH that omits Homebrew and pnpm-managed Node.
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
