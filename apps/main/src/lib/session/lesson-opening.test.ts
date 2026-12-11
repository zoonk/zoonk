import { describe, expect, it } from "vitest";
import { readLessonOpening } from "./lesson-opening";
import { getStopLessonHref } from "./stop-lesson-href";

const LESSON = "766616a9-d57d-40b3-891f-067742f5837e";
const GOAL = "c2f261a8-b154-47f5-ac96-a832828857c7";
const SET = "289775ed-1f10-4589-9c4d-e429b219deaa";

describe("a lesson's URL opening intent", () => {
  it("names the stop and the set it was shown in", () => {
    const href = getStopLessonHref({
      goalId: GOAL,
      setId: SET,
      stop: { key: `lesson:${LESSON}`, lessonId: LESSON },
    });

    const { pathname, searchParams } = new URL(href, "https://example.test");

    expect(pathname).toBe(`/learn/${LESSON}`);

    expect(readLessonOpening(Object.fromEntries(searchParams))).toStrictEqual({
      goalId: GOAL,
      setId: SET,
      stopKey: `lesson:${LESSON}`,
    });
  });

  it.each([
    { stop: `lesson:${LESSON}` },
    { goal: "wrong", stop: `lesson:${LESSON}` },
    { goal: GOAL, set: "wrong", stop: `lesson:${LESSON}` },
    { goal: GOAL, stop: `lesson:${LESSON}` },
    { goal: GOAL, stop: "" },
  ])("never turns malformed study intent into a standalone start", (query) => {
    expect(readLessonOpening(query)).toBe("invalid");
  });

  it("leaves a lesson opened on its own without one", () => {
    expect(readLessonOpening({ session: GOAL })).toBeNull();
  });
});
