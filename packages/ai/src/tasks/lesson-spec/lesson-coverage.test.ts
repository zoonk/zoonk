import { describe, expect, it } from "vitest";
import { findDroppedSkills, findUntaughtParts } from "./lesson-coverage";
import { type LessonSpec } from "./lesson-spec-rules";

const screen = {
  activityTemplate: null,
  brief: "",
  skills: [0],
  visual: null,
  visualKind: "none" as const,
};

function toSpec(coverage: { part: number; practicedOn: number[]; taughtOn: number[] }[]) {
  const spec: LessonSpec = {
    canDo: "",
    curriculum: {
      coverage,
      items: [{ code: "M6.1", examples: null, explanation: null, text: "Compare fractions" }],
      parts: [{ asks: "Compare fractions", code: "M6.1" }],
    },
    description: "",
    estimatedMinutes: 5,
    screens: [
      { ...screen, kind: "hook" },
      { ...screen, kind: "explanation" },
      { ...screen, kind: "check" },
    ],
    skills: [
      {
        description: "",
        example: "",
        hard: false,
        name: "Compare fractions",
        topic: "",
        useCase: "",
      },
    ],
    title: "",
  };

  return spec;
}

describe(findUntaughtParts, () => {
  it("counts a part only when one screen teaches it and a question practices it", () => {
    expect(findUntaughtParts(toSpec([{ part: 0, practicedOn: [2], taughtOn: [1] }]))).toStrictEqual(
      [],
    );

    const lost = ['M6.1: "Compare fractions"'];

    expect(findUntaughtParts(toSpec([]))).toStrictEqual(lost);

    expect(findUntaughtParts(toSpec([{ part: 0, practicedOn: [1], taughtOn: [0] }]))).toStrictEqual(
      lost,
    );
  });
});

describe(findDroppedSkills, () => {
  it("finds a skill the plan renamed, since the item is tied to its name", () => {
    const spec = toSpec([]);

    expect(findDroppedSkills({ asked: ["compare fractions"], spec })).toStrictEqual([]);

    expect(findDroppedSkills({ asked: ["Order fractions"], spec })).toStrictEqual([
      "Order fractions",
    ]);
  });
});
