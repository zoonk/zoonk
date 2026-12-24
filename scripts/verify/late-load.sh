#!/usr/bin/env bash
# late-load.sh build <name> builds one commit into a cache; late-load.sh time serves every build and times them in turn.
set -e
out=$OUT; mkdir -p "$out"; root=$PWD
pnpm install --frozen-lockfile --prefer-offline > "$out/install.log" 2>&1

prepare() {
  name=${1%%=*}; ref=${1#*=}; dir=$RUNNER_TEMP/$name
  git worktree add --detach "$dir" "$ref"
  cd "$dir"
  pnpm install --frozen-lockfile --prefer-offline
  env -u CI pnpm db:setup
}

serve() {
  name=${1%%=*}; dir=$RUNNER_TEMP/$name
  export ZOONK_DEV_PROJECT=$name TURBO_LOG_ORDER=stream TURBO_CACHE_DIR=$RUNNER_TEMP/turbo-$name
  ( cd "$dir"; exec setsid pnpm start main ) > "$out/$name.log" 2>&1 &
  url=$(cd "$dir"; node -e "import('./scripts/dev/config.mts').then((c) => console.log(c.getServiceUrl({ currentDirectory: process.cwd(), serviceName: 'main' })))")
  deadline=$((SECONDS + ${2}))
  # A public page: build C never answers a learner's page for someone signed out.
  until curl -sf --max-time 10 -o /dev/null "$url/courses"; do
    [ "$SECONDS" -gt "$deadline" ] && { echo "$name never answered"; tail -60 "$out/$name.log"; return 1; }
    sleep 1
  done
  echo "$name ready at $SECONDS s"; grep -E "Cached:|Time:" "$out/$name.log" || true
}

echo '{"db":0,"hold":0}' > /tmp/measure-shape.json
if [ "$1" = build ]; then
  for build in $BUILDS; do [ "${build%%=*}" = "$2" ] && { ( prepare "$build" ) > "$out/setup.log" 2>&1; serve "$build" 900; }; done
  pkill -KILL -f 'pnpm start' || true
  exit 0
fi
pnpm exec playwright install --with-deps chromium > "$out/browser.log" 2>&1 & browser=$!
list=""
for build in $BUILDS; do ( prepare "$build" ) > "$out/${build%%=*}-setup.log" 2>&1; list="$list ${build%%=*}=$RUNNER_TEMP/${build%%=*}"; done
for build in $BUILDS; do serve "$build" 420; done
wait "$browser"; echo "timing from $SECONDS s"
cd "$root"
VARIANTS="${list# }" node scripts/verify/late-load.mts 2>&1 | tee "$out/summary.txt"
status=${PIPESTATUS[0]}
echo "done at $SECONDS s"
{ echo '```'; cat "$out/summary.txt"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
pkill -KILL -f 'pnpm start' || true
exit "$status"
