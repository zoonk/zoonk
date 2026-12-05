import { expect, test } from "vitest";
import { shouldBlock } from "./stop-hand-back.mts";

const signature = JSON.stringify({
  head: "abc",
  problems: ["unresolved review thread"],
  waiting: [],
});

test("blocks the first time a turn ends on a PR that isn't ready", () => {
  expect(shouldBlock({ lastBlock: "", signature, stopHookActive: false })).toBe(true);
  expect(shouldBlock({ lastBlock: signature, signature, stopHookActive: false })).toBe(true);
});

test("blocks again when the turn it continued changed what's open", () => {
  const changed = JSON.stringify({
    head: "def",
    problems: ["unresolved review thread"],
    waiting: [],
  });

  expect(shouldBlock({ lastBlock: signature, signature: changed, stopHookActive: true })).toBe(
    true,
  );
});

test("lets the continued turn end when nothing changed, so a session is never held forever", () => {
  expect(shouldBlock({ lastBlock: signature, signature, stopHookActive: true })).toBe(false);
});
