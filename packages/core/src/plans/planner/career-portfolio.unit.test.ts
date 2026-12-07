import { describe, expect, it } from "vitest";
import { type BuildPlanInput, buildPlan } from "./build-plan";
import { fromIsoDate } from "./plan-calendar";
import { type PlanGraphSkill, parsePlanSettings } from "./plan-state";
import { type PlannerLesson } from "./plan-units";

const TODAY = fromIsoDate("2026-09-28");

function skill(
  skillId: string,
  attrs: Pick<PlanGraphSkill, "area" | "phase"> & Partial<PlanGraphSkill>,
): PlanGraphSkill {
  return { lessons: 6, name: skillId, skillId, weight: null, ...attrs };
}

function lessonsFor(skillId: string, count: number): PlannerLesson[] {
  return Array.from({ length: count }, (_, index) => ({
    chapterId: skillId,
    lessonId: `${skillId}-${index}`,
    minutes: 3,
    skillIds: [skillId],
    title: `${skillId} ${index + 1}`,
  }));
}

function careerInput({ outcome }: { outcome: boolean }): BuildPlanInput {
  const skills = [
    skill("research", { area: "Research", phase: 0 }),
    skill("interviews", { area: "Research", phase: 0 }),
    skill("flows", { area: "Design", phase: 1 }),
    skill("screens", { area: "Design", phase: 1 }),
    skill("testing", { area: "Testing", phase: 2 }),
    skill("case-scope", { area: "Portfolio", outcome, phase: 3 }),
    skill("case-design", { area: "Portfolio", outcome, phase: 3 }),
    skill("case-study", { area: "Portfolio", outcome, phase: 3 }),
    skill("resume", { area: "Job search", outcome, phase: 4 }),
  ];

  return {
    goal: { dailyMinutes: 20, kind: "learn", targetDate: fromIsoDate("2027-03-29") },
    graph: {
      phases: ["Research", "Design", "Testing", "Portfolio", "Job search"].map((name) => ({
        milestone: null,
        name,
      })),
      skills,
    },
    items: [],
    lessons: skills.flatMap((item) => lessonsFor(item.skillId, item.lessons)),
    mockMinutes: 0,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map([
      ["interviews", ["research"]],
      ["screens", ["flows"]],
      ["case-scope", ["research"]],
      ["case-design", ["case-scope", "flows"]],
      ["case-study", ["case-design", "testing"]],
      ["resume", ["case-study"]],
    ]),
    readiness: new Map(),
    settings: parsePlanSettings({ startDate: "2026-09-28" }),
    today: TODAY,
  };
}

function firstPlaces(plan: ReturnType<typeof buildPlan>): Map<string, number> {
  const lessons = plan.items.filter((item) => item.kind === "lesson");

  return lessons.reduce(
    (places, item, index) =>
      item.skillId && !places.has(item.skillId) ? places.set(item.skillId, index) : places,
    new Map<string, number>(),
  );
}

describe("a career change whose goal needs a portfolio", () => {
  it("builds each portfolio piece as soon as the skills it applies are learned", () => {
    const plan = buildPlan(careerInput({ outcome: true }));
    const place = firstPlaces(plan);
    const at = (skillId: string) => place.get(skillId) ?? -1;

    expect(at("case-scope")).toBeLessThan(at("interviews"));
    expect(at("case-design")).toBeLessThan(at("screens"));
    expect(at("case-study")).toBeGreaterThan(at("testing"));
    expect(at("resume")).toBeGreaterThan(at("case-study"));

    const bosses = plan.items.filter((item) => item.kind === "boss").map((item) => item.phase);

    expect(bosses).toStrictEqual([...new Set(bosses)].toSorted((a, b) => a - b));
  });

  it("keeps the graph's order for a goal with no portfolio", () => {
    const place = firstPlaces(buildPlan(careerInput({ outcome: false })));

    expect(place.get("case-scope")).toBeGreaterThan(place.get("testing") ?? 0);
  });
});

describe("a career change short on time", () => {
  const PREREQUISITES = new Map([
    ["spreadsheets", ["tables"]],
    ["spreadsheet-project", ["tables", "spreadsheets"]],
    ["sql-filters", ["tables"]],
    ["sql-totals", ["sql-filters"]],
    ["sql-project", ["sql-totals", "metrics"]],
    ["dataframes", ["python"]],
    ["full-project", ["dataframes", "sql-project"]],
    ["resume", ["sql-project"]],
    ["interviews", ["sql-project"]],
  ]);

  function shortCareer(dailyMinutes: number): BuildPlanInput {
    const skills = [
      skill("tables", { area: "Data", phase: 0 }),
      skill("spreadsheets", { area: "Spreadsheets", phase: 0 }),
      skill("spreadsheet-project", { area: "Portfolio", outcome: true, phase: 0 }),
      skill("sql-filters", { area: "SQL", phase: 1 }),
      skill("sql-totals", { area: "SQL", phase: 1 }),
      skill("metrics", { area: "Analysis", phase: 1 }),
      skill("sql-project", { area: "Portfolio", outcome: true, phase: 2 }),
      skill("python", { area: "Python", phase: 3 }),
      skill("dataframes", { area: "Python", phase: 3 }),
      skill("full-project", { area: "Portfolio", outcome: true, phase: 4 }),
      skill("resume", { area: "Job search", outcome: true, phase: 4 }),
      skill("interviews", { area: "Job search", outcome: true, phase: 4 }),
    ].map((item) => ({ ...item, lessons: item.outcome ? 18 : 9 }));

    return {
      ...careerInput({ outcome: true }),
      goal: { dailyMinutes, kind: "learn", targetDate: fromIsoDate("2026-11-28") },
      graph: {
        phases: ["Start", "Queries", "SQL work", "Python", "Hired"].map((name) => ({
          milestone: null,
          name,
        })),
        skills,
      },
      lessons: skills.flatMap((item) => lessonsFor(item.skillId, item.lessons)),
      prerequisites: PREREQUISITES,
    };
  }

  function listBuiltOn(skillId: string, seen = new Set<string>()): Set<string> {
    (PREREQUISITES.get(skillId) ?? []).forEach((id) => {
      seen.add(id);
      listBuiltOn(id, seen);
    });

    return seen;
  }

  it("keeps no project without the bases it builds on, giving way from the last project", () => {
    const plan = buildPlan(shortCareer(12));
    const place = firstPlaces(plan);
    const taught = [...place.keys()];
    const outcomes = ["spreadsheet-project", "sql-project", "full-project", "resume", "interviews"];

    expect(taught).toContain("sql-project");
    expect(taught).not.toContain("interviews");

    outcomes
      .filter((skillId) => place.has(skillId))
      .forEach((skillId) =>
        listBuiltOn(skillId).forEach((base) => {
          expect(place.get(base) ?? Infinity).toBeLessThan(place.get(skillId) ?? -1);
        }),
      );
  });
});
