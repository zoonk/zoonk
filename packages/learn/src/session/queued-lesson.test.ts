import { describe, expect, it } from "vitest";
import { getQueuedLesson } from "./queued-lesson";
import { type StudyBlock } from "./session-types";

function lesson(status: NonNullable<StudyBlock["lesson"]>["status"]): StudyBlock["lesson"] {
  return { setAside: false, status };
}

describe(getQueuedLesson, () => {
  it("reads a lesson nobody asked for yet as ready, since Start is what asks for it", () => {
    expect(getQueuedLesson({ kind: "learn", lesson: null })).toBe("ready");
  });

  it("never waits for a task that isn't a lesson", () => {
    expect(getQueuedLesson({ kind: "review", lesson: lesson("generating") })).toBe("ready");
  });
});
