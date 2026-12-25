import { describe, expect, it } from "vitest";
import { getShownLesson } from "./shown-lesson";

describe(getShownLesson, () => {
  it.each(["failed", "notStarted"] as const)(
    "ends the wait with a way to try again once nothing writes the lesson (%s)",
    (status) => {
      const read = { generationId: null, setAside: false, status };

      expect(getShownLesson({ generationId: "old-run", lesson: "notStarted", read })).toStrictEqual(
        { generationId: null, lesson: "failed" },
      );
    },
  );
});
