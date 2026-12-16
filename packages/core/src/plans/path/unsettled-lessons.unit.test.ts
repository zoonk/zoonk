import { describe, expect, it } from "vitest";
import { getFullySettledSkillIds } from "./unsettled-lessons";

describe(getFullySettledSkillIds, () => {
  it("keeps an added-back lesson and an unwritten topic in the build despite known siblings", () => {
    const known = ["restored", "waiting", "known"].map((skillId) => ({
      kind: "lesson" as const,
      lessonId: skillId,
      skillId,
      status: "testedOut" as const,
    }));

    const settled = getFullySettledSkillIds({
      items: [
        { kind: "lesson", lessonId: "again", skillId: "restored", status: "todo" },
        ...known,
        { kind: "lesson", lessonId: null, skillId: "waiting", status: "todo" },
        { kind: "lesson", lessonId: "aside", skillId: "known", status: "skipped" },
        { kind: "checkpoint", lessonId: null, skillId: "known", status: "todo" },
      ],
      lessons: [],
    });

    expect([...settled]).toStrictEqual(["known"]);
  });
});
