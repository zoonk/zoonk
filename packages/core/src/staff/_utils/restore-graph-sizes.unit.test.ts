import { type CourseLevel } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { type PlanGraph, type PlanGraphSkill } from "../../plans/path/plan-state";
import { restoreGraphSizes } from "./restore-graph-sizes";

function situation(skillId: string, lessons: number, more?: Partial<PlanGraphSkill>) {
  return { area: null, lessons, name: skillId, phase: 0, skillId, weight: null, ...more };
}

const BANDS = new Map<string, CourseLevel>([
  ["greet", "beginner"],
  ["introduce", "beginner"],
  ["family", "beginner"],
  ["debate", "intermediate"],
]);

describe(restoreGraphSizes, () => {
  it("puts stretched situations back at their graph's sizes, by its band's ratio when it doesn't list one", () => {
    const stretched: PlanGraph = {
      phases: [],
      skills: [
        situation("greet", 50),
        situation("introduce", 60),
        situation("family", 55),
        situation("debate", 14),
      ],
    };

    const restored = restoreGraphSizes({
      bands: BANDS,
      graph: stretched,
      sizes: new Map([
        ["greet", 10],
        ["introduce", 12],
        ["debate", 14],
      ]),
    });

    expect(restored?.skills.map((skill) => skill.lessons)).toStrictEqual([10, 12, 11, 14]);
  });

  it("finds nothing to restore in a plan its sizing shrank to the learner's hours", () => {
    const shrunk: PlanGraph = {
      phases: [],
      skills: [situation("greet", 4, { graphLessons: 10 }), situation("introduce", 12)],
    };

    expect(
      restoreGraphSizes({
        bands: BANDS,
        graph: shrunk,
        sizes: new Map([
          ["greet", 10],
          ["introduce", 12],
        ]),
      }),
    ).toBeNull();
  });

  it("never grows a situation its graph doesn't list", () => {
    const healthy: PlanGraph = {
      phases: [],
      skills: [situation("greet", 4), situation("introduce", 10)],
    };

    expect(
      restoreGraphSizes({ bands: BANDS, graph: healthy, sizes: new Map([["greet", 8]]) })?.skills,
    ).toStrictEqual([situation("greet", 8), situation("introduce", 10)]);
  });
});
