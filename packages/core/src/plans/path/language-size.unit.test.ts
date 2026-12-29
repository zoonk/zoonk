import { type CourseLevel } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { sizeLanguageGraph } from "./language-size";
import { type PlanGraph } from "./plan-state";

const SITUATIONS: [lessons: number, band: CourseLevel][] = [
  [5, "beginner"],
  [3, "beginner"],
  [6, "beginner"],
  [4, "intermediate"],
  [8, "intermediate"],
  [5, "intermediate"],
  [7, "advanced"],
  [8, "advanced"],
];

const GRAPH: PlanGraph = {
  skills: SITUATIONS.map(([lessons], index) => ({
    area: "Romanian",
    lessons,
    name: `Situation ${index + 1}`,
    round: 0,
    skillId: `s${index + 1}`,
    weight: null,
  })),
};

const BANDS = new Map(SITUATIONS.map(([, band], index) => [`s${index + 1}`, band]));

function size({ aim, graph = GRAPH, level }: { aim: string; graph?: PlanGraph; level: string }) {
  return sizeLanguageGraph({
    bands: BANDS,
    goal: { details: { level }, kind: "language" },
    graph,
    state: { goal: { aim }, settings: { stopsAtAim: true } },
  });
}

function lessonsOf(graph: PlanGraph): Record<string, number> {
  return Object.fromEntries(graph.skills.map((skill) => [skill.skillId, skill.lessons]));
}

describe(sizeLanguageGraph, () => {
  const levels = ["none", "basic", "A1", "A2", "A2+", "intermediate", "B1", "B1+", "B2"];
  const aims = ["A2", "A2+", "B1", "B1+", "B2", "B2+", "C1"];

  it.each(levels.flatMap((level) => aims.map((aim) => [level, aim] as const)))(
    "never plans a situation past its graph's size, from %s aiming at %s",
    (level, aim) => {
      const { graph, planned } = size({ aim, level });
      const graphSizes = lessonsOf(GRAPH);

      for (const skill of [...planned.skills, ...graph.skills]) {
        expect(skill.lessons).toBeLessThanOrEqual(graphSizes[skill.skillId] ?? 0);
      }
    },
  );

  it("plans a beginner aiming at C1 at the graph's sizes", () => {
    expect(lessonsOf(size({ aim: "C1", level: "none" }).planned)).toStrictEqual(lessonsOf(GRAPH));
  });

  it("caps a situation an older graph gave weeks of lessons, but not a course's own chapter", () => {
    const wideGraph = {
      ...GRAPH,
      skills: GRAPH.skills.map((skill, index) => ({
        ...skill,
        lessons: 25,
        ...(index === 0 && { outlined: true }),
      })),
    };

    expect(lessonsOf(size({ aim: "A2", graph: wideGraph, level: "none" }).planned)).toStrictEqual({
      s1: 25,
      s2: 8,
      s3: 8,
    });
  });
});
