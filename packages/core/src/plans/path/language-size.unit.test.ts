import { type CourseLevel } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { describe, expect, it } from "vitest";
import { type LanguageStart } from "../../language/aims/language-aims";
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

/** The first two are A1's set phrases, the third is where the learner tells something. */
const CEFR = new Map<string, CefrLevel>([
  ["s1", "A1"],
  ["s2", "A1"],
  ["s3", "A2"],
]);

function size({
  aim,
  cefrLevels = CEFR,
  graph = GRAPH,
  sides,
  start,
}: {
  aim: string | null;
  cefrLevels?: ReadonlyMap<string, CefrLevel>;
  graph?: PlanGraph;
  sides?: Parameters<typeof sizeLanguageGraph>[0]["sides"];
  start: LanguageStart;
}) {
  return sizeLanguageGraph({
    bands: BANDS,
    cefrLevels,
    goal: { kind: "language" },
    graph,
    sides,
    start,
    state: { goal: { aim }, settings: { stopsAtAim: true } },
  });
}

function lesson(skillId: string) {
  return {
    chapterId: `chapter-${skillId}`,
    lessonId: `lesson-${skillId}`,
    minutes: 4,
    skillIds: [skillId],
    title: skillId,
  };
}

function lessonsOf(graph: PlanGraph): Record<string, number> {
  return Object.fromEntries(graph.skills.map((skill) => [skill.skillId, skill.lessons]));
}

describe(sizeLanguageGraph, () => {
  const starts = ["A1", "A2", "B1", "C1"] as const;
  const aims = ["A2", "A2+", "B1", "B1+", "B2", "B2+", "C1"];

  it.each(starts.flatMap((start) => aims.map((aim) => [start, aim] as const)))(
    "never plans a situation past its graph's size, from %s aiming at %s",
    (start, aim) => {
      const { graph, planned } = size({ aim, start });
      const graphSizes = lessonsOf(GRAPH);

      for (const skill of [...planned.skills, ...graph.skills]) {
        expect(skill.lessons).toBeLessThanOrEqual(graphSizes[skill.skillId] ?? 0);
      }
    },
  );

  it("plans a beginner aiming at C1 at the graph's sizes", () => {
    expect(lessonsOf(size({ aim: "C1", start: "A1" }).planned)).toStrictEqual(lessonsOf(GRAPH));
  });

  it.each([
    { aim: "B1", kept: ["s3", "s4", "s5", "s6"], start: "A2" },
    { aim: "A2", kept: ["s3"], start: "A2" },
    { aim: null, kept: ["s4", "s5", "s6", "s7", "s8"], start: "B1" },
  ] as const)(
    "starts at $start aiming at $aim past what comes before it",
    ({ aim, kept, start }) => {
      const { graph, planned } = size({ aim, start });
      const planning = planned.skills.map((skill) => skill.skillId);

      expect(planning).toStrictEqual(kept);

      expect(
        graph.skills.filter((skill) => skill.pastLevel).map((skill) => skill.skillId),
      ).toStrictEqual(["s1", "s2", "s3"].filter((id) => !planning.includes(id)));
    },
  );

  it("starts where the course's chapters say, and by its own level for a situation none teaches yet", () => {
    const { planned } = size({
      aim: "B1",
      cefrLevels: new Map([["s3", "A2"]]),
      sides: { ahead: [lesson("s1"), lesson("s4")], passed: [lesson("s2"), lesson("s1")] },
      start: "A2",
    });

    expect(planned.skills.map((skill) => skill.skillId)).toStrictEqual([
      "s1",
      "s3",
      "s4",
      "s5",
      "s6",
    ]);
  });

  it("passes over only the first meeting while nobody has tagged the band", () => {
    const { planned } = size({ aim: "A2", cefrLevels: new Map(), start: "A2" });

    expect(planned.skills.map((skill) => skill.skillId)).toStrictEqual(["s2", "s3"]);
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

    expect(lessonsOf(size({ aim: "A2", graph: wideGraph, start: "A1" }).planned)).toStrictEqual({
      s1: 25,
      s2: 8,
      s3: 8,
    });
  });
});
