import { describe, expect, it } from "vitest";
import { countGapLessons, orderPrerequisiteChain } from "./gap-size";

function edge(skillId: string, prerequisiteId: string) {
  return { prerequisiteId, skillId };
}

describe(orderPrerequisiteChain, () => {
  it("puts everything a skill rests on before it, the root last", () => {
    const edges = [
      edge("percent", "fractions"),
      edge("percent", "decimals"),
      edge("decimals", "fractions"),
      edge("fractions", "division"),
    ];

    expect(orderPrerequisiteChain({ edges, rootId: "percent" })).toStrictEqual([
      "division",
      "fractions",
      "decimals",
      "percent",
    ]);
  });

  it("skips a cycle instead of following it", () => {
    const edges = [edge("a", "b"), edge("b", "c"), edge("c", "a")];

    expect(orderPrerequisiteChain({ edges, rootId: "a" })).toStrictEqual(["c", "b", "a"]);
  });
});

describe(countGapLessons, () => {
  const lessons = [
    { chapterId: "fractions-chapter", lessonId: "l1", skillIds: ["fractions"] },
    { chapterId: "fractions-chapter", lessonId: "l2", skillIds: ["fractions", "decimals"] },
    { chapterId: "planned-chapter", lessonId: "l3", skillIds: ["decimals"] },
  ];

  it("counts each new lesson once and a skill without lessons as one placeholder", () => {
    const count = countGapLessons({
      lessons,
      plannedLessonIds: new Set(["l3"]),
      skillIds: ["fractions", "decimals", "percent"],
    });

    expect(count.lessons).toBe(3);

    expect(count.perSkill).toStrictEqual(
      new Map([
        ["fractions", 2],
        ["decimals", 2],
        ["percent", 1],
      ]),
    );
  });
});
