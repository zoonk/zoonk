import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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
  "git commit -m \"don't\" --amend -m 'two words'",
  "git commit --no-verify -m 'fix'",
  "gh pr merge 42 --squash",
  "git push --force origin main",
  "git push -f",
  "git push --force-with-lease origin cw/x",
  "pnpm lint 2>&1 | tail -5 && git commit -m 'fix'",
  "pnpm exec vitest run a.test.mts | grep Tests && git add a.mts && git commit -m 'fix'",
  "pnpm build | tee build.log && git push",
  "git add -A .",
  "git add -A 2>/dev/null && git commit -m 'fix'",
  "git add -A 2>&1 && git commit -m 'fix'",
  "git add -A # every file",
  'git add -A "$PWD"',
  "git add -A ':(top)'",
  "git add ..",
  "pnpm test | tail -20 &&\ngit commit -m 'fix'",
  "git diff | pnpm check | tail -3 && git commit -m 'fix'",
  "cd packages/core && pnpm exec vitest run a.test.ts 2>&1 | tail -3 && git add a.ts && git commit -m 'fix' && git push",
  "pkill -f 'next dev'",
  "pnpm dev:stop; killall node",
  "pgrep -f playground | xargs kill",
  '"/Applications/Blender.app/Contents/MacOS/Blender" -b --python scene.py',
  "pnpm dev:render blender -b --python a.py; blender --background --python b.py",
  "gh api repos/zoonk/zoonk/actions/runs/1/pending_deployments -F 'environment_ids[]=2' -f state=approved -f comment=ok",
  'gh api -X POST "repos/zoonk/zoonk/actions/runs/1/pending_deployments" --input body.json',
  "gh api --method=POST /repos/zoonk/zoonk/actions/runs/$RUN/pending_deployments \\\n  --input -",
  "gh api repos/zoonk/zoonk/actions/runs/1/deployment_protection_rule -f state=approved",
  "gh \\\n api -X POST repos/zoonk/zoonk/actions/runs/1/pending_deployments --input body.json",
  "gh 'api' -X POST repos/zoonk/zoonk/actions/runs/1/pending_deployments",
  "gh api --jq '.[]|.id' repos/zoonk/zoonk/actions/runs/1/pending_deployments -X POST",
  "E=graphql; gh api $E -f query='mutation { approveDeployments(input: {}) { clientMutationId } }'",
  "Q='mutation { approveDeployments(input: {}) { clientMutationId } }'; gh api graphql -f query=\"$Q\"",
  'gh api graphql --input - <<\'EOF\'\n{"query":"mutation { rejectDeployments(input: {}) { clientMutationId } }"}\nEOF',
  "gh api graphql -f query='mutation { approveDeployments(input: {}) { clientMutationId } }'",
  "gh api -X PUT repos/zoonk/zoonk/environments/app-stores",
  "gh api -X DELETE 'repos/zoonk/zoonk/environments/app-stores'",
  "gh api repos/zoonk/zoonk/environments/app-stores/deployment-branch-policies -f name=main",
  "curl -X POST -d @body.json https://api.github.com/repos/zoonk/zoonk/actions/runs/1/pending_deployments",
  "curl -sXPOST 'https://api.github.com/repos/zoonk/zoonk/actions/runs/1/pending_deployments' -d @body.json",
  'gh api -X POST "repos/$(gh repo view --json nameWithOwner | jq -r .nameWithOwner)/actions/runs/1/pending_deployments" --input body.json',
  'curl https://api.github.com/graphql -d \'{"query":"mutation { approveDeployments(input: {}) { clientMutationId } }"}\'',
  "vercel",
  "vercel --prod",
  "cd apps/main && vercel deploy --prebuilt",
  "vercel --scope zoonk deploy",
  "npx vercel@latest redeploy https://zoonk.vercel.app",
  "vercel sandbox create --vcpus 4 --scope zoonk",
  "vercel --scope zoonk sandbox run -- pnpm build",
  "pnpm dlx sandbox create",
  "gh workflow run pr-preview.yml --ref cw/x -f pr=42",
  "gh api -X POST repos/zoonk/zoonk/actions/workflows/pr-preview.yml/dispatches -f ref=cw/x",
])("blocks %s", (command) => {
  expect(blockedReason(command)).not.toBeNull();
});

test.each([
  "git add apps/main/src/page.tsx packages/core/src/plan.ts",
  "git add ./scripts/agents/guard-command.mts",
  "git add -A packages/core apps/main/src/page.tsx",
  "git add -A -n . | head",
  "git add -N . && git diff --stat",
  "git status --short | head -3 && git add apps/main && git commit -m 'fix'",
  "git add packages/core && git diff --cached --stat | tail -3 && git commit -m 'fix'",
  "git log --oneline HEAD..origin/main | wc -l && git push",
  "git commit -m 'never use --amend or git stash'",
  'git commit -m "explain why git add -A is gone"',
  "git commit -F - <<'EOF'\nfix: stop using --no-verify\nEOF",
  "gh pr view 42",
  "git stash push -u -m wip",
  "git stash pop",
  "git push -u origin cw/agent-first-codebase-audit",
  "pnpm lint > lint.log 2>&1 && git commit -m 'fix'",
  "set -o pipefail; pnpm lint | tail -5 && git commit -m 'fix'",
  "pnpm test || git status | head && echo done",
  "git commit -m 'fix' && git log --oneline | head -1",
  "pnpm dev:stop",
  "kill 4242",
  "pkill -P 4242",
  "pkill -INT -P $(cat server.pid)",
  "pkill -0 -f nothing",
  "pgrep -f playground",
  "pnpm dev:render \\\n  blender --background --python scene.py -- --out /tmp",
  "gh api repos/zoonk/zoonk/actions/runs/1/pending_deployments",
  "gh api repos/zoonk/zoonk/environments/app-stores --jq .protection_rules",
  "gh secret set SENTRY_AUTH_TOKEN --env app-testing < token.txt",
  'gh workflow run apps-submit.yml --ref v2.14.0 -f notes="$(cat notes.json)"',
  "gh run rerun 1 --failed",
  "git commit -m 'block gh api approveDeployments and pending_deployments -X POST'",
  "pnpm preview 42",
  "vercel billing usage --since 7d --json",
  "vercel metrics vercel.request.count --scope zoonk --group-by route",
  "vercel inspect dpl_123 --logs | grep deploy",
  "vercel sandbox list && vercel sandbox remove sbx_123",
  "vercel --version",
  'ZOONK_OWNER_SAID="yes, one sandbox" vercel sandbox create',
  "git commit -m 'stop vercel deploy from a branch'",
  "ls .vercel; cat apps/main/vercel.json",
  "which vercel; ls node_modules/vercel | head",
  "vercel build --prod",
])("allows %s", (command) => {
  expect(blockedReason(command)).toBeNull();
});

// The payload Codex's PreToolUse hook sends (`.codex/hooks.json`); Claude Code's carries the same field.
test.each([
  ["git -C /tmp push --force", 2],
  ['git commit -m "msg" --amend', 2],
  ["git status", 0],
  ["gh api graphql -f body='Toy: 1 signup' -f query='mutation($body: String!) {}'", 2],
  ['gh pr edit 1 --body "$BODY"', 2],
  ["gh pr comment 1 --body-file - <<'EOF'\nPublic text\nEOF", 0],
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

test.each([
  ["mcp__claude_ai_Vercel__create_deployment", 2],
  ["mcp__claude_ai_Vercel__create_sandboxes_v4", 2],
  ["mcp__codex_apps__vercel_create_deployment", 2],
  ["mcp__claude_ai_Vercel__list_deployments", 0],
])("answers a connector's %s with exit %i", (tool, status) => {
  const result = spawnSync(process.execPath, [GUARD], {
    input: JSON.stringify({ tool_input: {}, tool_name: tool }),
  });

  expect(result.status).toBe(status);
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

test.each([
  ["mcp__t3_code__pull_request_update", { title: "Toy input: 2 active learners" }],
  ["mcp__t3-code__comment_on_issue", { body: "| Sign-ups | **1** |" }],
  ["mcp__t3_code__pull_request_review", { comments: [{ body: "Retention: 0%" }] }],
  [
    "mcp__codex_apps__github_add_review_to_pr",
    { file_comments: [{ body: "demo@fixture.example.com" }] },
  ],
  ["mcp__codex_apps__github_reply_to_review_comment", { comment: "Authorization: Bearer FAKE" }],
  ["Bash", { command: "gh pr review 1 --body 'Toy revenue: $1'" }],
])("blocks a public draft through %s without repeating it", (tool, args) => {
  const result = spawnSync(process.execPath, [GUARD], {
    encoding: "utf8",
    input: JSON.stringify({ tool_input: args, tool_name: tool }),
  });

  expect(result.status).toBe(2);
  expect(result.stderr).toContain("Possible");
  expect(result.stderr).not.toMatch(/learners|sign-ups|retention|demo@|FAKE|revenue/iu);
});

test("checks the body file before a GitHub CLI edit", ({ onTestFinished }) => {
  const cwd = mkdtempSync(join(tmpdir(), "public-draft-"));
  onTestFinished(() => rmSync(cwd, { force: true, recursive: true }));

  const check = (command: string) =>
    spawnSync(process.execPath, [GUARD], {
      input: JSON.stringify({ cwd, tool_input: { command }, tool_name: "Bash" }),
    }).status;

  const file = join(cwd, "toy draft.md");
  writeFileSync(file, "Toy input: 1 signup");

  const edit = "gh issue edit 1 --body-file 'toy draft.md'";

  expect(check(edit)).toBe(2);
  expect(check("gh api graphql -F body=@'toy draft.md'")).toBe(2);

  writeFileSync(file, "A retry now counts once.");

  expect(check(`grep -F retry 'toy draft.md' && ${edit}`)).toBe(0);
  expect(check(`cd sub && ${edit}`)).toBe(2);
});

function guardStatus(command: string): number | null {
  return spawnSync(process.execPath, [GUARD], {
    input: JSON.stringify({ cwd: "/tmp", tool_input: { command }, tool_name: "Bash" }),
  }).status;
}

test("reads a draft through the command's own variables, folders and heredocs", ({
  onTestFinished,
}) => {
  const cwd = mkdtempSync(join(tmpdir(), "public-draft-"));
  onTestFinished(() => rmSync(cwd, { force: true, recursive: true }));

  const write = (text: string) => `S=${cwd}; cat > $S/new.md <<'EOF'\n${text}\nEOF\n`;
  const create = "gh pr create --title 'fix(core): x' --body-file";
  writeFileSync(join(cwd, "saved.md"), "Toy input: 1 signup");

  expect(guardStatus(`${write("A retry now counts once.")}${create} $S/new.md`)).toBe(0);
  expect(guardStatus(`${write("Toy input: 1 signup")}${create} $S/new.md`)).toBe(2);
  expect(guardStatus(`S=${cwd}; ${create} "$S/saved.md"`)).toBe(2);
  expect(guardStatus(`cd ${cwd} && ${create} saved.md`)).toBe(2);
  expect(guardStatus(`cd ${cwd} && ls; ${create} saved.md; cd sub`)).toBe(2);
  expect(guardStatus(`BODY=ok; BODY+=$(cat x); gh pr comment 1 --body "$BODY"`)).toBe(2);

  expect(
    guardStatus(`${write("A retry.")}cat ${cwd}/saved.md >> $S/new.md; ${create} $S/new.md`),
  ).toBe(2);

  expect(guardStatus(`S=$(mktemp -d); ${create} $S/saved.md`)).toBe(2);

  writeFileSync(join(cwd, "saved.md"), "A retry now counts once.");

  expect(guardStatus(`S=${cwd}; ${create} "$S/saved.md"`)).toBe(0);
  expect(guardStatus(`cd ${cwd} && ${create} saved.md`)).toBe(0);
});
