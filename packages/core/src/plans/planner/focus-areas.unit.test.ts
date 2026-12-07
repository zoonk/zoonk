import { describe, expect, it } from "vitest";
import { type BuildPlanInput, buildPlan } from "./build-plan";
import { fromIsoDate, toIsoDate } from "./plan-calendar";
import { type PlanGraphSkill, parsePlanSettings } from "./plan-state";
import { type PlannerLesson } from "./plan-units";

const TODAY = fromIsoDate("2026-09-28");

function skill(skillId: string, attrs: Partial<PlanGraphSkill>): PlanGraphSkill {
  return { area: null, lessons: 1, name: skillId, phase: 0, skillId, weight: null, ...attrs };
}

function lessonsFor(skillId: string, count: number): PlannerLesson[] {
  return Array.from({ length: count }, (_, index) => ({
    chapterId: "chapter",
    lessonId: `${skillId}-${index + 1}`,
    minutes: 3,
    skillIds: [skillId],
    title: `${skillId} ${index + 1}`,
  }));
}

function shortPlan(focusAreas: string[]): BuildPlanInput {
  return {
    goal: { dailyMinutes: 12, kind: "learn", targetDate: fromIsoDate("2026-10-07") },
    graph: {
      phases: [
        { milestone: null, name: "Research" },
        { milestone: null, name: "Design" },
        { milestone: null, name: "Projects" },
      ],
      skills: [
        skill("research", { area: "Research", lessons: 8 }),
        skill("design", { area: "Design", lessons: 8, phase: 1 }),
        skill("projects", { area: "Projects", lessons: 4, phase: 2 }),
      ],
    },
    items: [],
    lessons: [
      ...lessonsFor("research", 8),
      ...lessonsFor("design", 8),
      ...lessonsFor("projects", 4),
    ],
    mockMinutes: 150,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map(),
    readiness: new Map(),
    settings: parsePlanSettings({ focusAreas, startDate: "2026-09-28" }),
    today: TODAY,
  };
}

function plannedLessons(input: BuildPlanInput): string[] {
  return buildPlan(input).items.flatMap((item) => (item.lessonId ? [item.lessonId] : []));
}

function countPicked(lessons: readonly string[]): number {
  return lessons.filter((id) => id.startsWith("research") || id.startsWith("design")).length;
}

describe("focusing on an area of a plan short on time", () => {
  it("gives a focused area its depth, leaving other depth out instead", () => {
    const unfocused = plannedLessons(shortPlan([]));
    const focused = plannedLessons(shortPlan(["Projects"]));

    expect(unfocused.filter((id) => id.startsWith("projects"))).toHaveLength(3);
    expect(focused.filter((id) => id.startsWith("projects"))).toHaveLength(4);
    expect(focused.length).toBeLessThanOrEqual(unfocused.length + 1);
  });

  it("keeps every other area's core when a big area gets the focus", () => {
    const focused = plannedLessons(shortPlan(["Research", "Design"]));
    const areas = ["research", "design", "projects"];

    expect(areas.filter((area) => focused.some((id) => id.startsWith(area)))).toStrictEqual(areas);

    const unfocused = plannedLessons(shortPlan([]));

    expect(countPicked(focused)).toBeGreaterThanOrEqual(countPicked(unfocused));
  });
});

function examPlan(settings: object): BuildPlanInput {
  return {
    goal: { dailyMinutes: 30, kind: "exam", targetDate: fromIsoDate("2026-12-20") },
    graph: {
      phases: [
        { milestone: null, name: "Basics" },
        { milestone: null, name: "Core" },
        { milestone: null, name: "Practice" },
      ],
      skills: [
        skill("pt-basics", { area: "Portuguese", lessons: 6 }),
        skill("math", { area: "Math", lessons: 20 }),
        skill("pt-texts", { area: "Portuguese", lessons: 6, phase: 1 }),
        skill("law", { area: "Law", lessons: 6, phase: 2 }),
      ],
    },
    items: [],
    lessons: [
      ...lessonsFor("pt-basics", 6),
      ...lessonsFor("math", 20),
      ...lessonsFor("pt-texts", 6),
      ...lessonsFor("law", 6),
    ],
    mockMinutes: 60,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map([["pt-texts", ["pt-basics"]]]),
    readiness: new Map(),
    settings: parsePlanSettings({ startDate: "2026-09-28", ...settings }),
    today: TODAY,
  };
}

function firstDay(input: BuildPlanInput, skillId: string): string | null {
  const days = buildPlan(input)
    .items.filter((item) => item.lessonId?.startsWith(skillId) && item.scheduledFor)
    .map((item) => toIsoDate(item.scheduledFor ?? TODAY))
    .toSorted();

  return days[0] ?? null;
}

describe("an exam's subject the learner focused on", () => {
  it("joins the study cycle from the start instead of over the first weeks", () => {
    const unfocused = firstDay(examPlan({}), "law") ?? "";
    const focused = firstDay(examPlan({ focusAreas: ["Law"] }), "law") ?? "";

    expect(focused).toBe("2026-09-28");
    expect(fromIsoDate(unfocused).getTime()).toBeGreaterThan(fromIsoDate(focused).getTime());
  });
});

describe("a subject the learner is past the basics of", () => {
  it("starts past its foundations and keeps what builds on them", () => {
    const input = examPlan({ pastBasicsAreas: ["Portuguese"] });

    expect(firstDay(input, "pt-basics")).toBeNull();
    expect(firstDay(input, "pt-texts")).not.toBeNull();
    expect(firstDay(input, "law")).not.toBeNull();
  });
});

function countArea(lessons: readonly string[], skillId: string): number {
  return lessons.filter((id) => id.startsWith(skillId)).length;
}

describe("an area the learner wants less of", () => {
  it("gives it less of a plan short on time and the others more, keeping its core", () => {
    const usual = plannedLessons(shortPlan([]));

    const reduced = plannedLessons({
      ...shortPlan([]),
      settings: parsePlanSettings({ reducedAreas: ["Research"], startDate: "2026-09-28" }),
    });

    expect(countArea(reduced, "research")).toBeLessThan(countArea(usual, "research"));
    expect(countArea(reduced, "research")).toBeGreaterThanOrEqual(1);

    expect(countArea(reduced, "design") + countArea(reduced, "projects")).toBeGreaterThan(
      countArea(usual, "design") + countArea(usual, "projects"),
    );
  });

  it("gives an exam's subject fewer of its lessons when time is short", () => {
    const short = {
      dailyMinutes: 12,
      kind: "exam" as const,
      targetDate: fromIsoDate("2026-10-20"),
    };

    const usual = plannedLessons({ ...examPlan({}), goal: short });
    const reduced = plannedLessons({ ...examPlan({ reducedAreas: ["Math"] }), goal: short });

    expect(countArea(reduced, "math")).toBeLessThan(countArea(usual, "math"));
    expect(countArea(reduced, "law")).toBeGreaterThanOrEqual(countArea(usual, "law"));
  });
});

const CHAIN_AREAS = ["Basics", "Methods", "Analysis", "Capstone"];

function chainPlan({
  days,
  focusAreas,
  outcome = false,
}: {
  days: number;
  focusAreas: string[];
  outcome?: boolean;
}): BuildPlanInput {
  const skills = CHAIN_AREAS.flatMap((area, phase) =>
    Array.from({ length: 4 }, (_, index) =>
      skill(`${area.toLowerCase()}-${index + 1}`, { area, lessons: 6, outcome, phase }),
    ),
  );

  return {
    goal: {
      dailyMinutes: 30,
      kind: "learn",
      targetDate: fromIsoDate(toIsoDate(new Date(TODAY.getTime() + (days - 1) * 86_400_000))),
    },
    graph: { phases: CHAIN_AREAS.map((name) => ({ milestone: null, name })), skills },
    items: [],
    lessons: skills.flatMap((entry) =>
      lessonsFor(entry.skillId, 6).map((lesson) => ({ ...lesson, minutes: 10 })),
    ),
    mockMinutes: 0,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map(
      CHAIN_AREAS.slice(1).flatMap((area, phase) =>
        Array.from({ length: 4 }, (_, index) => [
          `${area.toLowerCase()}-${index + 1}`,
          [`${(CHAIN_AREAS[phase] ?? "").toLowerCase()}-${index + 1}`],
        ]),
      ),
    ),
    readiness: new Map(),
    settings: parsePlanSettings({ focusAreas, startDate: toIsoDate(TODAY) }),
    today: TODAY,
  };
}

describe("focusing on a later area that builds on earlier ones, when time is short", () => {
  it.each([10, 14, 20])("brings it in by the date with %i days to go", (days) => {
    const unfocused = plannedLessons(chainPlan({ days, focusAreas: [] }));
    const focused = plannedLessons(chainPlan({ days, focusAreas: ["Capstone"] }));

    expect(countArea(focused, "capstone")).toBeGreaterThan(countArea(unfocused, "capstone"));
  });

  it("brings it in when its skills are kept whole", () => {
    const planned = plannedLessons(
      chainPlan({ days: 20, focusAreas: ["Capstone"], outcome: true }),
    );

    expect(countArea(planned, "capstone")).toBeGreaterThan(0);
  });

  it.each([10, 14])("brings in each of two focused areas with %i days to go", (days) => {
    const unfocused = plannedLessons(chainPlan({ days, focusAreas: [] }));
    const capstone = plannedLessons(chainPlan({ days, focusAreas: ["Capstone"] }));
    const both = plannedLessons(chainPlan({ days, focusAreas: ["Methods", "Capstone"] }));

    expect(countArea(both, "capstone")).toBeGreaterThan(countArea(unfocused, "capstone"));
    expect(countArea(both, "methods")).toBeGreaterThanOrEqual(countArea(capstone, "methods"));
  });

  it("studies what the focused area builds on before it", () => {
    const planned = plannedLessons(chainPlan({ days: 10, focusAreas: ["Capstone"] }));
    const first = planned.findIndex((id) => id.startsWith("capstone-1"));

    expect(first).toBeGreaterThan(-1);

    expect(
      ["basics-1", "methods-1", "analysis-1"].every((base) => {
        const at = planned.findIndex((id) => id.startsWith(base));
        return at !== -1 && at < first;
      }),
    ).toBe(true);
  });
});
