import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const ROOT = join(import.meta.dirname, "../..");
const SCRIPT = /scripts\/agents\/(?<script>[\w-]+\.mts)/gu;

const TOOLS = [
  "Bash",
  "Edit",
  "Read",
  "mcp__t3-code__create_issue",
  "mcp__t3-code__delegate_task",
  "mcp__t3-code__pull_request_create",
  "mcp__github__create_issue",
];

type HookGroup = { hooks?: unknown; matcher?: string };

function hookGroups(path: string, event: string): HookGroup[] {
  const config: unknown = JSON.parse(readFileSync(join(ROOT, path), "utf8"));
  const hooks = (config as { hooks: Record<string, HookGroup[] | undefined> }).hooks;
  return hooks[event] ?? [];
}

function guardsFor(path: string, event: string, tool: string): string[] {
  const scripts = hookGroups(path, event)
    .filter(({ matcher }) => !matcher || new RegExp(`^(?:${matcher})$`, "u").test(tool))
    .flatMap(({ hooks }) => [...JSON.stringify(hooks).matchAll(SCRIPT)])
    .map((match) => match.groups?.script ?? "");

  return [...new Set(scripts)].toSorted((a, b) => a.localeCompare(b));
}

test.each([
  "mcp__t3-code__create_issue",
  "mcp__t3_code__comment_on_issue",
  "mcp__t3-code__pull_request_create",
  "mcp__t3_code__pull_request_update",
  "mcp__t3-code__pull_request_respond",
  "mcp__t3_code__pull_request_review",
  "mcp__codex_apps__github_add_review_to_pr",
  "mcp__codex_apps__github_update_issue",
  "mcp__github__reply_to_review_comment",
])("checks public text before %s", (tool) => {
  for (const config of [".claude/settings.json", ".codex/hooks.json"]) {
    expect(guardsFor(config, "PreToolUse", tool)).toContain("guard-command.mts");
  }
});

test.each(TOOLS)("Claude Code and Codex guard %s alike", (tool) => {
  for (const event of ["PreToolUse", "Stop"]) {
    expect(guardsFor(".codex/hooks.json", event, tool)).toStrictEqual(
      guardsFor(".claude/settings.json", event, tool),
    );
  }
});
