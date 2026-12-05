import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import { type DayStep, type LessonStatus } from "@zoonk/learn/session/session-types";
import { describe, expect, it } from "vitest";
import { getAskedRunId, getNextStopLesson } from "./next-step-lesson";

const ASKED: LessonRequest = { generationId: "run-asked", status: "writing" };

function lessonStep(status: LessonStatus | null, setAside = false): DayStep {
  return {
    kind: "learn",
    lesson: status ? { setAside, status } : null,
    lessonId: "lesson",
    position: 1,
  } as DayStep;
}

describe(getNextStopLesson, () => {
  it("waits for a lesson the learner asked for that no run picked up yet", () => {
    const facts = { request: ASKED, step: lessonStep("notStarted") };

    expect(getNextStopLesson({ ...facts, limit: null })).toBe("notStarted");
    expect(getAskedRunId(facts)).toBe("run-asked");
  });

  it("waits for Try again's run while the saved lesson still says the last try failed", () => {
    const facts = { request: ASKED, step: lessonStep("failed") };

    expect(getNextStopLesson({ ...facts, limit: null })).toBe("notStarted");
    expect(getAskedRunId(facts)).toBe("run-asked");
  });

  it("opens a written lesson even when the address still carries the request that wrote it", () => {
    const facts = { request: ASKED, step: lessonStep("ready") };

    expect(getNextStopLesson({ ...facts, limit: null })).toBe("ready");
    expect(getAskedRunId(facts)).toBeNull();
  });
});
