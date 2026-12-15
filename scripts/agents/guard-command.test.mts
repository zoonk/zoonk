import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "vitest";
import { blockedReason, issueReason } from "./guard-command.mts";

const GUARD = join(import.meta.dirname, "guard-command.mts");

test.each([
  "git add -A",
  "git add --all",
  "git add apps/main && git add -A",
  "git commit -am 'fix'",
  "git commit --all -m 'fix'",
  "git -c user.name=a commit --amend",
  "git --no-pager -C apps/main add .",
  "git commit -m 'fix' --amend",
  "git commit --no-verify -m 'fix'",
  "gh pr merge 42 --squash",
  "git push --force origin main",
  "git push -f",
  "git push --force-with-lease origin cw/x",
  "git push origin cw/base cw/top",
  "git push --atomic origin cw/base cw/top",
  "git -C ../top push -q origin HEAD:cw/base HEAD:cw/top > push.log 2>&1",
  'git push -u origin "$base" "$top"',
  "git push origin \\\n  cw/base \\\n  cw/top",
  "git push --all origin",
  "gh stack push",
  "gh stack sync",
  "pnpm lint 2>&1 | tail -5 && git commit -m 'fix'",
  "pnpm exec vitest run a.test.mts | grep Tests && git add a.mts && git commit -m 'fix'",
  "pnpm build | tee build.log && git push",
  "pkill -f 'next dev'",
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
  "gh pr view 42",
  "git stash push -u -m wip",
  "git stash pop",
  "git push -u origin cw/agent-first-codebase-audit",
  "git push origin cw/base && git push origin cw/top",
  "git push origin cw/base\ngit push origin cw/top",
  "git push -u origin HEAD > push.log 2>&1",
  "(git push -q origin HEAD) 2>&1 | tail -3",
  "git push origin --delete cw/base cw/top",
  "git push origin tag v1.2.3",
  "gh stack link 12 4399",
  "pnpm lint > lint.log 2>&1 && git commit -m 'fix'",
  "set -o pipefail; pnpm lint | tail -5 && git commit -m 'fix'",
  "pnpm test || git status | head && echo done",
  "git commit -m 'fix' && git log --oneline | head -1",
  "pnpm dev:stop",
  "kill 4242",
  "pkill -P 4242",
  "pgrep -f playground",
])("allows %s", (command) => {
  expect(blockedReason(command)).toBeNull();
});

// The payload Codex's PreToolUse hook sends (`.codex/hooks.json`); Claude Code's carries the same field.
test.each([
  ["git -C /tmp push --force", 2],
  ['git commit -m "msg" --amend', 2],
  ["git status", 0],
])("answers a Codex hook call for %s with exit %i", (command, status) => {
  const payload = {
    cwd: "/tmp",
    hook_event_name: "PreToolUse",
    session_id: "session",
    tool_input: { command },
    tool_name: "Bash",
  };

  const result = spawnSync(process.execPath, [GUARD], {
    encoding: "utf8",
    input: JSON.stringify(payload),
  });

  expect(result.status).toBe(status);
  expect(result.stderr.startsWith("Blocked")).toBe(status === 2);
});

const onTask = () => true;
const onMain = () => false;

test.each([
  ["gh issue create --title 'x' --body-file body.md", ""],
  ["gh issue create -R zoonk/zoonk --title 'x'", ""],
  ["gh issue create --repo https://github.com/zoonk/zoonk --title 'x'", ""],
  ['gh issue create --repo "zoonk/zoonk" --title x', ""],
  ["gh --repo zoonk/zoonk issue create --title x --body-file body.md", ""],
  ["gh issue new --title x --body-file body.md", ""],
  ["", "mcp__t3-code__create_issue"],
  ["", "mcp__t3_code__create_issue"],
  ["", "mcp__codex_apps__github_create_issue"],
])("stops filing from a task's checkout: %s %s", (command, tool) => {
  expect(issueReason({ command, tool }, onTask)).toContain("part of the task");
});

test.each([
  ["gh issue create --title 'x'", "", onMain],
  ["ZOONK_FIND_OUTSIDE_TASK=1 gh issue create --title 'x'", "", onTask],
  ["gh issue create --repo vercel/next.js --title 'x'", "", onTask],
  ["gh issue comment 42 --body 'more'", "", onTask],
  ["git commit -m 'never gh issue create mid-task'", "", onTask],
  ["gh issue create --help", "", onTask],
  ["gh -R vercel/next.js issue create --title x", "", onTask],
  ["gh issue list --search 'issue create'", "", onTask],
  ['gh issue create -R "vercel/next.js" --title x', "", onTask],
  ["", "mcp__t3-code__create_issue", onMain],
])("lets %s %s through", (command, tool, holdsTask) => {
  expect(issueReason({ command, tool }, holdsTask)).toBeNull();
});

test("lets an issue tool file in another repository", () => {
  const filing = {
    command: "",
    repo: "vercel/next.js",
    tool: "mcp__codex_apps__github_create_issue",
  };

  expect(issueReason(filing, onTask)).toBeNull();
});
