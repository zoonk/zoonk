import { type LessonRequest } from "@zoonk/learner-web/lib/lessons/use-lesson-writing";
import { describe, expect, it } from "vitest";
import { getAskedRunId, getNextStopLesson } from "./next-stop-lesson";

const ASKED: LessonRequest = { generationId: "run-asked", status: "writing" };

describe(getNextStopLesson, () => {
  it.each(["notStarted", "failed"] as const)(
    "waits for the run the learner asked for while the saved lesson still says %s",
    (status) => {
      const facts = { request: ASKED, saved: { setAside: false, status } };

      expect(getNextStopLesson({ ...facts, limit: null })).toBe("notStarted");
      expect(getAskedRunId(facts)).toBe("run-asked");
    },
  );

  it("opens a written lesson even when the address still carries the request that wrote it", () => {
    const facts = { request: ASKED, saved: { setAside: false, status: "ready" as const } };

    expect(getNextStopLesson({ ...facts, limit: null })).toBe("ready");
    expect(getAskedRunId(facts)).toBeNull();
  });

  it("offers Start on a lesson nobody asked for yet", () => {
    expect(
      getNextStopLesson({
        limit: null,
        request: { status: "idle" },
        saved: { setAside: false, status: "notStarted" },
      }),
    ).toBe("ready");
  });
});
