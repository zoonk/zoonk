import { describe, expect, it } from "vitest";
import { getShownLesson } from "./shown-lesson";

const asked = { generationId: "run-asked-for", lesson: "notStarted" } as const;

describe(getShownLesson, () => {
  it("keeps waiting for a lesson the learner asked for until readiness answers", () => {
    expect(getShownLesson({ ...asked, read: null })).toStrictEqual(asked);
  });

  it("follows the run readiness says is writing, though the learner's tap named another", () => {
    const read = { generationId: "run-writing", setAside: false, status: "generating" } as const;

    expect(getShownLesson({ ...asked, read })).toStrictEqual({
      generationId: "run-writing",
      lesson: "writing",
    });
  });

  it.each(["failed", "notStarted"] as const)(
    "ends the wait with a way to try again once nothing writes the lesson (%s)",
    (status) => {
      const read = { generationId: null, setAside: false, status };

      expect(getShownLesson({ ...asked, read }).lesson).toBe("failed");
      expect(getShownLesson({ generationId: null, lesson: "writing", read }).lesson).toBe("failed");
    },
  );
});
