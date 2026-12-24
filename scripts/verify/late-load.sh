#!/usr/bin/env bash
# Builds each commit named in BUILDS (name=ref) in a checkout of its own, serves them all and times them in turn.
set -e
out=$OUT; mkdir -p "$out"; root=$PWD; list=""
pnpm install --frozen-lockfile --prefer-offline
pnpm exec playwright install --with-deps chromium
env -u CI pnpm db:setup
echo '{"db":0,"hold":0}' > /tmp/measure-shape.json
for build in $BUILDS; do
  name=${build%%=*}; ref=${build#*=}; dir=$RUNNER_TEMP/$name
  git worktree add --detach "$dir" "$ref"
  ( cd "$dir"; cp "$root/.env" . 2>/dev/null || true; pnpm install --frozen-lockfile --prefer-offline; env -u CI pnpm db:setup ) > "$out/$name-setup.log" 2>&1
  ( cd "$dir"; ZOONK_DEV_PROJECT=$name TURBO_LOG_ORDER=stream exec setsid pnpm start main ) > "$out/$name.log" 2>&1 &
  url=$(cd "$dir"; ZOONK_DEV_PROJECT=$name node -e "import('./scripts/dev/config.mts').then((c) => console.log(c.getServiceUrl({ currentDirectory: process.cwd(), serviceName: 'main' })))")
  deadline=$((SECONDS + 1000))
  until curl -sf --max-time 10 -o /dev/null "$url/today"; do
    [ "$SECONDS" -gt "$deadline" ] && { tail -80 "$out/$name.log"; exit 1; }
    sleep 2
  done
  echo "$name ready at $SECONDS s"
  list="$list $name=$dir"
done
VARIANTS="${list# }" node scripts/verify/late-load.mts | tee "$out/summary.txt"
{ echo '```'; cat "$out/summary.txt"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
pkill -KILL -f 'pnpm start' || true
