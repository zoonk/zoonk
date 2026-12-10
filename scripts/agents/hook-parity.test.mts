import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const ROOT = join(import.meta.dirname, "../..");
const GUARD_EVENTS = ["PreToolUse", "Stop"];
const SCRIPT = /scripts\/agents\/(?<script>[\w-]+\.mts)/gu;

function guardScripts(path: string, event: string): string[] {
  const config: unknown = JSON.parse(readFileSync(join(ROOT, path), "utf8"));
  const text = JSON.stringify((config as { hooks: Record<string, unknown> }).hooks[event] ?? []);
  const scripts = [...text.matchAll(SCRIPT)].map((match) => match.groups?.script ?? "");
  return [...new Set(scripts)].toSorted((a, b) => a.localeCompare(b));
}

test.each(GUARD_EVENTS)("Claude Code and Codex run the same %s guards", (event) => {
  expect(guardScripts(".codex/hooks.json", event)).toStrictEqual(
    guardScripts(".claude/settings.json", event),
  );
});
