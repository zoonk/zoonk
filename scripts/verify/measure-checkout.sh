#!/usr/bin/env bash
# For the Measure pages workflow: measure-checkout.sh <checkout> <report folder> [verify:pages flags…],
# with APP, EMAIL, FLAGS and PATHS from its inputs.
set -e

checkout=$1
out=$2
app=${APP:-main}
shift 2

cd "$checkout"
pnpm install --frozen-lockfile --prefer-offline
pnpm exec playwright install --with-deps chromium
# db:setup leaves the databases to CI when CI is set; here it makes and seeds them.
env -u CI pnpm db:setup
mkdir -p "$out"

# A company's page, a school's and Teams sign in through the API.
services=("$app")
if [ "$app" = sites ] || [ "$app" = schools ] || [ "$app" = teams ]; then services=(api "$app"); fi

# In CI, Turbo holds a task's output until it ends, and a server never ends.
TURBO_LOG_ORDER=stream ZOONK_QUERY_LOG="$out/queries.jsonl" \
  setsid pnpm start "${services[@]}" > "$out/start.log" 2>&1 &
server=$!
# pnpm start outlives a TERM, and its services stop by themselves once it's gone.
trap 'kill -KILL -- -"$server" 2> /dev/null || true; wait "$server" || true' EXIT

# Sites has no address until it runs: its port changes, and it opens at the seeded company.
app_url() {
  node -e "import('./scripts/dev/service-port.mts').then(({ getAppUrl }) => console.log(getAppUrl({ app: process.argv[1], checkout: process.cwd() })))" "$app" 2> /dev/null || true
}

# shellcheck disable=SC2206 # PATHS is a list.
paths=($PATHS)
deadline=$((SECONDS + 1200))

# Next prints that it's ready before its port answers. The API has no page at /, so this waits on
# the first page to measure, which answers even when it redirects a signed-out visitor.
until url=$(app_url) && [ -n "$url" ] && curl --silent --fail --max-time 10 --output /dev/null "$url${paths[0]}"; do
  if ! kill -0 "$server" 2> /dev/null || [ "$SECONDS" -gt "$deadline" ]; then
    cat "$out/start.log"
    exit 1
  fi

  sleep 2
done

# A failing check exits 1 after writing the report, which the workflow reads.
# shellcheck disable=SC2086 # FLAGS is a list.
pnpm verify:pages ${APP:+--app "$APP"} ${EMAIL:+--email "$EMAIL"} --queries "$out/queries.jsonl" --out "$out" \
  "$@" $FLAGS "${paths[@]}" || true
