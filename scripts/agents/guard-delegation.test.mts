import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "vitest";
import { blockedReason } from "./guard-delegation.mts";

const GUARD = join(import.meta.dirname, "guard-delegation.mts");

test.each([
  { role: "implementation", target: { model: "claude-fable-5-2" } },
  { role: "implementation", target: { model: "gpt-6.2-astra" } },
  { role: "test", target: { model: "claude-fable-5-2" } },
  { role: "implementation", target: {} },
  { role: "implementation" },
  { role: "design", task: "Build the sign-in screen" },
  {},
])("blocks %o", (delegation) => {
  expect(blockedReason(delegation)).not.toBeNull();
});

test.each([
  { role: "implementation", target: { model: "claude-opus-5-5" } },
  { role: "implementation", target: { model: "gpt-6.2-sol" } },
  { role: "design", target: { model: "gpt-6.2-astra" } },
  { role: "review", target: { model: "claude-fable-5-2" } },
  { role: "general", target: { model: "claude-fable-5-2" } },
  { target: { model: "claude-haiku-5-5" } },
])("allows %o", (delegation) => {
  expect(blockedReason(delegation)).toBeNull();
});

test.each([
  ["claude-fable-5-2", 2],
  ["claude-opus-5-5", 0],
])("answers a hook call for an implementation lane on %s with exit %i", (model, status) => {
  const payload = {
    hook_event_name: "PreToolUse",
    session_id: "session",
    tool_input: { role: "implementation", target: { model }, task: "Build the sets lane." },
    tool_name: "mcp__t3-code__delegate_task",
  };

  const result = spawnSync(process.execPath, [GUARD], {
    encoding: "utf8",
    input: JSON.stringify(payload),
  });

  expect(result.status).toBe(status);
  expect(result.stderr.startsWith("Blocked")).toBe(status === 2);
});
