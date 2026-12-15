import { type CourseLevel } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { keepSituationLessons, sizeLanguageGraph } from "./language-size";
import { type PlanGraph } from "./plan-state";
import { getStandInLessons } from "./plan-units";

const SITUATIONS: [lessons: number, band: CourseLevel][] = [
  [10, "beginner"],
  [12, "beginner"],
  [13, "beginner"],
  [14, "intermediate"],
  [15, "intermediate"],
  [16, "intermediate"],
  [17, "advanced"],
  [18, "advanced"],
];

const GRAPH: PlanGraph = {
  phases: [{ milestone: null, name: "Getting by" }],
  skills: SITUATIONS.map(([lessons], index) => ({
    area: "Romanian",
    lessons,
    name: `Situation ${index + 1}`,
    phase: 0,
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

function lesson(lessonId: string, position: number) {
  return {
    chapterId: "chapter",
    courseOrder: { phase: 0, position },
    lessonId,
    minutes: 4,
    skillIds: ["s1"],
    title: lessonId,
  };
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

  it("shrinks a band to a narrow gap's hours, and sizes it from the graph again for a higher aim", () => {
    const wideGraph = {
      ...GRAPH,
      skills: GRAPH.skills.map((skill) => ({ ...skill, lessons: skill.lessons * 20 })),
    };

    const narrow = size({ aim: "B1", graph: wideGraph, level: "A2+" });
    const intermediate = narrow.planned.skills.map((skill) => skill.lessons);

    expect(intermediate.reduce((sum, lessons) => sum + lessons, 0)).toBe(694);
    expect(intermediate).toStrictEqual([216, 231, 247]);

    const raised = size({ aim: "B2", graph: narrow.graph, level: "A2+" });

    expect(lessonsOf(raised.planned)).toStrictEqual({ s4: 280, s5: 300, s6: 320 });
    expect(raised.graph.skills.every((skill) => skill.graphLessons === undefined)).toBe(true);
  });

  it("shows a band the graph has no situations in as a later phase", () => {
    const { planned } = size({
      aim: "C1",
      graph: { ...GRAPH, skills: GRAPH.skills.slice(0, 6) },
      level: "none",
    });

    expect(planned.phases.at(-1)).toMatchObject({ later: true, name: "C1–C2" });
  });
});

describe(keepSituationLessons, () => {
  it("plans the lessons a learner finished, then a situation's next ones in course order up to its size", () => {
    const written = Array.from({ length: 14 }, (_, index) => lesson(`l${index + 1}`, index + 1));

    const kept = keepSituationLessons({
      graph: GRAPH,
      items: [{ lessonId: "l13", skillId: "s1", status: "done" }],
      lessons: written.toReversed(),
      settings: {},
    });

    expect(kept.map((each) => each.lessonId).toSorted()).toStrictEqual(
      ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8", "l9", "l13"].toSorted(),
    );
  });

  it("keeps a lesson the learner asked to go deeper with on top of the situation's size", () => {
    const written = Array.from({ length: 11 }, (_, index) => lesson(`l${index + 1}`, index + 1));

    const kept = keepSituationLessons({
      graph: GRAPH,
      items: [{ lessonId: "l1", skillId: "s1", status: "done" }],
      lessons: written,
      settings: {
        deepenings: [
          {
            anchorLessonId: "l1",
            id: "d",
            lessonIds: ["l11"],
            objective: "More",
            skillId: "s1",
            write: false,
          },
        ],
      },
    });

    expect(kept.map((each) => each.lessonId)).toStrictEqual(written.map((each) => each.lessonId));
  });

  it.each([
    ["a chapter two situations share", ["s1", "s2"]],
    ["a lesson linked to another situation since", ["s2"]],
  ])("counts a lesson finished under a situation for it, in %s", (_case, skillIds) => {
    const shared = Array.from({ length: 4 }, (_, index) => ({
      ...lesson(`l${index + 1}`, index + 1),
      skillIds,
    }));

    const kept = keepSituationLessons({
      graph: GRAPH,
      items: shared.map((each) => ({ lessonId: each.lessonId, skillId: "s1", status: "done" })),
      lessons: shared,
      settings: {},
    });

    const standIns = getStandInLessons({ lessons: kept, skills: GRAPH.skills });

    expect([standIns.get("s1"), standIns.get("s2")]).toStrictEqual([6, 12]);
  });
});
