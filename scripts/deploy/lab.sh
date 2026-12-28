#!/bin/bash
# Lab only: lab.sh install|build <app>. LAB_MODE=full builds without the steps the real change removes.
set -e
case "$1" in
  install)
    [ "$LAB_MODE" = full ] || rm -rf node_modules apps/*/node_modules packages/*/node_modules
    pnpm install --frozen-lockfile --filter "$2..."
    ;;
  build)
    case "$2" in main | brands) pnpm site-pictures:pull "$2" ;; esac
    if [ "$LAB_MODE" = full ]; then
      pnpm turbo run build --only --filter="$2"
    else
      pnpm turbo run build --filter="$2" && node scripts/deploy/trim-build-cache.mts "$2"
    fi
    ;;
esac
