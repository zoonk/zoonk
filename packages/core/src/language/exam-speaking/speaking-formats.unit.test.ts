import { describe, expect, it } from "vitest";
import { getSpeakingFormat, listTaskCriteria } from "./speaking-formats";

function criteriaOf(task: string) {
  const format = getSpeakingFormat({ exam: "cambridge", level: "B2" });

  if (!format) {
    throw new Error("No B2 First paper");
  }

  return listTaskCriteria({ format, task }).map((criterion) => criterion.key);
}

describe(listTaskCriteria, () => {
  it("rates B2 First's long turn without Interactive Communication, which a monologue can't show", () => {
    expect(criteriaOf("p2")).toStrictEqual([
      "grammarVocabulary",
      "discourse",
      "pronunciation",
      "global",
    ]);
  });
});

describe("a speaking task's activity", () => {
  it("gives the same activity to tasks the papers name alike", () => {
    const b1 = getSpeakingFormat({ exam: "goethe", level: "B1" });
    const a2 = getSpeakingFormat({ exam: "goethe", level: "A2" });

    expect([a2?.tasks[2]?.activity, b1?.tasks[0]?.activity]).toStrictEqual([
      "planTogether",
      "planTogether",
    ]);
  });
});
