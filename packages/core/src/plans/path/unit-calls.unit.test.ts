import { describe, expect, it } from "vitest";
import { leaveOutCalls } from "./unit-calls";

type Row = Parameters<typeof leaveOutCalls>[0]["items"][number];

function lessons(first: number, statuses: Row["status"][]): Row[] {
  return statuses.map((status, index) => ({
    id: `lesson-${first + index}`,
    kind: "lesson",
    lessons: null,
    stageId: first + index,
    status,
  }));
}

function call(stageId: number): Row {
  return { id: `call-${stageId}`, kind: "checkpoint", lessons: null, stageId, status: "todo" };
}

/** One lesson a stage, with a call after the third and the sixth. */
function path(first: Row["status"][], second: Row["status"][]): Row[] {
  return [...lessons(1, first), call(3), ...lessons(4, second), call(6)];
}

function withoutCalls(items: Row[], started: string[] = []) {
  const left = leaveOutCalls({ calls: false, items, startedItemIds: new Set(started) });
  return { calls: left.items.filter(({ kind }) => kind === "checkpoint"), passed: left.passedIds };
}

describe(leaveOutCalls, () => {
  it("passes a call only once every stage it asks about is over, a skipped one included", () => {
    const ahead: Row["status"][] = ["todo", "todo", "todo"];

    expect(withoutCalls(path(["done", "skipped", "testedOut"], ahead))).toStrictEqual({
      calls: [],
      passed: ["call-3"],
    });

    expect(withoutCalls(path(["todo", "done", "done"], ahead)).passed).toStrictEqual([]);
  });

  it("keeps the call under way for someone whose Plus ended", () => {
    const items = path(["done", "done", "done"], ["done", "done", "done"]);

    expect(withoutCalls(items, ["call-3"])).toMatchObject({
      calls: [{ id: "call-3" }],
      passed: ["call-6"],
    });
  });
});
