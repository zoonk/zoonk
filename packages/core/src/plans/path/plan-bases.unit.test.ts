import { describe, expect, it } from "vitest";
import { findPathBases } from "./plan-bases";
import { type PlanGraph } from "./plan-state";

function skill(skillId: string, outcome = false): PlanGraph["skills"][number] {
  return {
    area: outcome ? "Job search" : "Research",
    lessons: 12,
    name: skillId,
    ...(outcome ? { outcome } : {}),
    round: 0,
    skillId,
    weight: null,
  };
}

describe(findPathBases, () => {
  it("keeps a career's basics as bases when its résumé builds on the portfolio", () => {
    const bases = findPathBases({
      bands: new Map([
        ["research", "beginner"],
        ["portfolio", "intermediate"],
        ["resume", "beginner"],
      ]),
      graph: { skills: [skill("research"), skill("portfolio", true), skill("resume", true)] },
      items: [],
      lessons: [],
      prerequisites: new Map([
        ["portfolio", ["research"]],
        ["resume", ["portfolio"]],
      ]),
      settings: { skippedAreas: [] },
      topicLevels: [],
    });

    expect(bases.map((base) => [base.skillId, base.neededFor])).toStrictEqual([
      ["research", ["portfolio"]],
    ]);
  });
});
