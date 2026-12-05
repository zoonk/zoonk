import { describe, expect, it } from "vitest";
import { getQueuedLesson } from "./queued-lesson";
import { type StudyBlock } from "./session-types";

function lesson(status: NonNullable<StudyBlock["lesson"]>["status"]): StudyBlock["lesson"] {
  return { setAside: false, status };
}

describe(getQueuedLesson, () => {
  it("waits for a lesson that's being written", () => {
    expect(getQueuedLesson({ kind: "learn", lesson: lesson("generating") })).toBe("writing");
  });

  it("offers another try for a lesson whose writing failed", () => {
    expect(getQueuedLesson({ kind: "learn", lesson: lesson("failed") })).toBe("failed");
  });

  it("reads a lesson nobody asked for yet as ready, since Start is what asks for it", () => {
    expect(getQueuedLesson({ kind: "learn", lesson: null })).toBe("ready");
  });

  it("never waits for a task that isn't a lesson", () => {
    expect(getQueuedLesson({ kind: "review", lesson: lesson("generating") })).toBe("ready");
  });
});
