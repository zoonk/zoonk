import { expect, test } from "vitest";
import { blockedReason } from "./guard-command.mts";

test.each([
  "git add -A",
  "git add --all",
  "git add .",
  "git -C apps/main add .",
  "git add apps/main && git add -A",
  "git commit -am 'fix'",
  "git commit -a -m 'fix'",
  "git commit --all -m 'fix'",
  "git add ./",
  "git -c user.name=a add -A",
  "git -c user.name=a commit --amend",
  "git --no-pager -C apps/main add .",
  "git commit -m 'fix' --amend",
  "git commit --amend --no-edit",
  "git commit --no-verify -m 'fix'",
  "git push --no-verify",
  "gh pr merge 42 --squash",
  "git push --force origin main",
  "git push -f",
  "git push --force-with-lease origin cw/x",
  "pnpm lint 2>&1 | tail -5 && git commit -m 'fix'",
  "pnpm exec vitest run a.test.mts | grep Tests && git add a.mts && git commit -m 'fix'",
  "pnpm build | tee build.log && git push",
  "pkill -f 'next dev'",
  "pkill node",
  "pnpm dev:stop; killall node",
  "pgrep -f playground | xargs kill",
])("blocks %s", (command) => {
  expect(blockedReason(command)).not.toBeNull();
});

test.each([
  "git add apps/main/src/page.tsx packages/core/src/plan.ts",
  "git add ./scripts/agents/guard-command.mts",
  "git commit -m 'never use --amend or git stash'",
  'git commit -m "explain why git add -A is gone"',
  "git commit -F - <<'EOF'\nfix: stop using --no-verify\nEOF",
  "git log --grep stash",
  "git commit --allow-empty -m 'ci'",
  "gh pr view 42",
  "git stash push -u -m wip",
  "git stash pop",
  "git stash list",
  "git stash show -p stash@{0}",
  "git push -u origin cw/agent-first-codebase-audit",
  "pnpm lint",
  "pnpm lint > lint.log 2>&1 && git commit -m 'fix'",
  "set -o pipefail; pnpm lint | tail -5 && git commit -m 'fix'",
  "git log --oneline | head -5",
  "pnpm test || git status | head && echo done",
  "git commit -m 'fix' && git log --oneline | head -1",
  "pnpm lint | tail -5; git status",
  "pnpm dev:stop",
  "kill 4242",
  "pkill -P 4242",
  "pgrep -f playground",
  "git commit -m 'never pkill by name'",
])("allows %s", (command) => {
  expect(blockedReason(command)).toBeNull();
});
