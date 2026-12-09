import { describe, expect, it } from "vitest";
import { type ExistingPlanItem } from "../planner/plan-items";
import { type PlanGraphSkill, parsePlanSettings } from "../planner/plan-state";
import { type BuildPathInput, buildPath } from "./build-path";

function skill(skillId: string, fields: Partial<PlanGraphSkill> = {}): PlanGraphSkill {
  return { area: null, lessons: 6, name: skillId, phase: 0, skillId, weight: null, ...fields };
}

function pathInput(overrides: Partial<BuildPathInput> = {}): BuildPathInput {
  return {
    goal: { kind: "learn" },
    graph: {
      phases: [
        { milestone: null, name: "Foundations" },
        { milestone: null, name: "Build" },
      ],
      skills: [skill("a"), skill("b"), skill("c", { phase: 1 })],
    },
    items: [],
    lessons: [],
    prerequisites: new Map([["b", ["a"]]]),
    readiness: new Map(),
    settings: parsePlanSettings({}),
    ...overrides,
  };
}

function savedLesson(id: string, position: number): ExistingPlanItem {
  return {
    chapterId: null,
    completedAt: null,
    id,
    kind: "lesson",
    lessonId: id,
    phase: 0,
    position,
    scheduledFor: null,
    skillId: id,
    status: "todo",
    titleSnapshot: id,
  };
}

describe(buildPath, () => {
  it("keeps the chosen depth, puts a challenge after each phase, and is deterministic", () => {
    const input = pathInput({
      settings: parsePlanSettings({
        startDate: "2026-01-01",
        weekdayMinutes: [0, 0, 0, 0, 0, 0, 1],
      }),
    });

    const built = buildPath(input);

    expect(built.items.map(({ key, lessons }) => [key, lessons])).toStrictEqual([
      ["skill:a", 6],
      ["skill:b", 6],
      ["boss:0", null],
      ["skill:c", 6],
      ["boss:1", null],
    ]);

    expect(buildPath(input)).toStrictEqual(built);
  });

  it("places a phase challenge after the final lesson when placement marked it known", () => {
    const known = { ...savedLesson("a", 0), status: "testedOut" as const };

    const input = pathInput({
      graph: { phases: [{ milestone: null, name: "Foundations" }], skills: [skill("a")] },
      items: [known],
      prerequisites: new Map(),
    });

    expect(buildPath(input).items.map(({ key }) => key)).toStrictEqual(["lesson:a", "boss:0"]);
  });

  it("orders undated exam work by weight and weakness within a phase", () => {
    const input = pathInput({
      goal: { kind: "exam" },
      graph: {
        phases: [{ milestone: null, name: "Exam" }],
        skills: [
          skill("known", { weight: 5 }),
          skill("light", { weight: 1 }),
          skill("heavy", { weight: 4 }),
        ],
      },
      prerequisites: new Map(),
      readiness: new Map([
        ["known", { retrievabilityAtTarget: 1, stability: 10, state: "mastered" }],
      ]),
    });

    expect(buildPath(input).items.map((item) => item.key)).toStrictEqual([
      "skill:heavy",
      "skill:light",
      "skill:known",
      "boss:0",
    ]);
  });

  it.each([{}, { noticeDate: "2026-02-01" }])(
    "defaults to the first lessons of a base with either exam date setting %o",
    (settings) => {
      const input = pathInput({
        bases: [{ choices: ["deep", "essential", "quick", "skip"], known: false, skillId: "a" }],
        goal: { kind: "exam" },
        settings: parsePlanSettings(settings),
      });

      expect(buildPath(input).items.find(({ key }) => key === "skill:a")?.lessons).toBe(2);
    },
  );

  it("keeps an open item's id and place when new evidence reorders the exam; held-back lessons stay out", () => {
    const input = pathInput({
      goal: { kind: "exam" },
      graph: {
        phases: [{ milestone: null, name: "Exam" }],
        skills: [
          skill("a", { outlined: true, weight: 1 }),
          skill("b", { outlined: true, weight: 4 }),
          skill("c", { outlined: true, weight: 3 }),
        ],
      },
      heldLessonIds: new Set(["c"]),
      items: ["a", "b", "c"].map((id, position) => savedLesson(id, position)),
      lessons: ["a", "b", "c"].map((id) => ({
        chapterId: null,
        lessonId: id,
        minutes: 4,
        skillIds: [id],
        title: id,
      })),
      openSetKeys: new Set(["lesson:a"]),
      prerequisites: new Map(),
    });

    expect(buildPath(input).items.map(({ id, key }) => [id, key])).toStrictEqual([
      ["a", "lesson:a"],
      ["b", "lesson:b"],
      [null, "boss:0"],
    ]);
  });
});
