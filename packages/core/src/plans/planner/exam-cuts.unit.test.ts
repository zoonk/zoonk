import { describe, expect, it } from "vitest";
import { type TopicLevel } from "../../library/exams/topic-frequency";
import { type BuildPlanInput, buildPlan } from "./build-plan";
import { addDays, fromIsoDate, toIsoDate } from "./plan-calendar";
import { type PlanGraphSkill, parsePlanSettings } from "./plan-state";

const TODAY = fromIsoDate("2026-10-12");

function skill({ area, skillId }: { area: string; skillId: string }): PlanGraphSkill {
  return {
    area,
    lessons: 3,
    name: skillId,
    phase: 0,
    skillId,
    topics: [`Topic of ${skillId}`],
    weight: 3,
  };
}

function shortInput({
  skills,
  ...attrs
}: Partial<BuildPlanInput> & { skills: PlanGraphSkill[] }): BuildPlanInput {
  return {
    goal: { dailyMinutes: 5, kind: "exam", targetDate: addDays(TODAY, 3) },
    graph: { phases: [{ milestone: null, name: "Basics" }], skills },
    items: [],
    lessons: [],
    mockMinutes: 60,
    mode: "forced",
    paceFactor: 1,
    prerequisites: new Map(),
    readiness: new Map(),
    settings: parsePlanSettings({ startDate: toIsoDate(TODAY) }),
    today: TODAY,
    ...attrs,
  };
}

describe("an exam plan short on time", () => {
  it("keeps a topic missed once before one asked as often, though a later answer was right", () => {
    const plan = buildPlan(
      shortInput({
        answeredWrongSkillIds: new Set(["nucleus"]),
        knownSkillIds: new Set(["nucleus"]),
        skills: ["viruses", "nucleus"].map((skillId) => skill({ area: "Biology", skillId })),
      }),
    );

    expect(plan.waitingSkillIds).toStrictEqual(["viruses"]);
  });

  it("keeps a subject's most asked topic before what another subject's topic builds on", () => {
    const constitutional = ["principles", "federal", "rights"].map((skillId) =>
      skill({ area: "Constitutional law", skillId }),
    );

    const levels: TopicLevel[] = [
      ...constitutional.map(({ skillId }) => ({
        level: skillId === "rights" ? ("high" as const) : ("low" as const),
        subject: "Constitutional law",
        topic: `Topic of ${skillId}`,
      })),
      { level: "low", subject: "Political science", topic: "Topic of politics" },
    ];

    const plan = buildPlan(
      shortInput({
        prerequisites: new Map([["politics", ["principles", "federal"]]]),
        skills: [...constitutional, skill({ area: "Political science", skillId: "politics" })],
        topicLevels: levels,
      }),
    );

    expect(plan.waitingSkillIds).not.toContain("rights");
  });
});

describe("a class test short on time", () => {
  const PHASES = [
    ["functions", 0, []],
    ["limits", 0, ["functions"]],
    ["oneSided", 0, ["limits"]],
    ["infinite", 0, ["limits"]],
    ["derivative", 1, ["limits"]],
    ["rules", 1, ["derivative"]],
    ["chain", 1, ["rules"]],
    ["antiderivative", 2, ["rules"]],
    ["riemann", 2, ["functions"]],
    ["fundamental", 2, ["antiderivative", "riemann"]],
  ] as const;

  const skills: PlanGraphSkill[] = PHASES.map(([skillId, phase]) => ({
    ...skill({ area: "Calculus", skillId }),
    lessons: 4,
    phase,
  }));

  const input = shortInput({
    goal: { dailyMinutes: 15, kind: "exam", targetDate: addDays(TODAY, 21) },
    graph: {
      phases: [
        { milestone: null, name: "Limits" },
        { milestone: null, name: "Derivatives" },
        { milestone: null, name: "Integrals" },
      ],
      skills,
    },
    prerequisites: new Map(PHASES.map(([skillId, , required]) => [skillId, [...required]])),
    skills,
    topicLevels: skills.map(({ skillId }) => ({
      level: ["riemann", "fundamental", "antiderivative"].includes(skillId) ? "high" : "low",
      subject: "Calculus",
      topic: `Topic of ${skillId}`,
    })),
  });

  it("teaches what it keeps in the graph's order, though worth chose it", () => {
    const plan = buildPlan(input);
    const phaseOf = new Map(skills.map(({ phase, skillId }) => [skillId, phase]));

    const firstTaught = [
      ...new Set(
        plan.items.flatMap((item) =>
          item.kind === "lesson" && item.skillId ? [item.skillId] : [],
        ),
      ),
    ];

    const phases = firstTaught.map((skillId) => phaseOf.get(skillId) ?? 0);

    expect(plan.waitingSkillIds.length).toBeGreaterThan(0);
    expect(phases).toStrictEqual(phases.toSorted((a, b) => a - b));
  });
});

describe("an exam whose topics build on another subject's", () => {
  const skills: PlanGraphSkill[] = [
    { ...skill({ area: "B", skillId: "base" }), lessons: 8, weight: 2 },
    { ...skill({ area: "A", skillId: "application" }), lessons: 4, weight: 3 },
    { ...skill({ area: "B", skillId: "later" }), lessons: 4, weight: 2 },
  ];

  const prerequisites = new Map([
    ["application", ["base"]],
    ["later", ["application"]],
  ]);

  it.each([false, true])(
    "never teaches a topic without what it builds on (full course: %s)",
    (fullCourse) => {
      const plan = buildPlan(
        shortInput({
          goal: { dailyMinutes: 10, kind: "exam", targetDate: addDays(TODAY, 2) },
          lessons: skills.flatMap(({ lessons, skillId }) =>
            Array.from({ length: lessons }, (_, index) => ({
              chapterId: skillId,
              lessonId: `${skillId}${index}`,
              minutes: 5,
              skillIds: [skillId],
              title: `${skillId} ${index}`,
            })),
          ),
          prerequisites,
          settings: parsePlanSettings({ fullCourse, startDate: toIsoDate(TODAY) }),
          skills,
        }),
      );

      const taught = plan.items.flatMap((item) =>
        item.kind === "lesson" && item.skillId ? [item.skillId] : [],
      );

      const first = (skillId: string) => taught.indexOf(skillId);

      const before = [...prerequisites].flatMap(([skillId, required]) =>
        taught.includes(skillId)
          ? required.filter((id) => first(id) === -1 || first(id) > first(skillId))
          : [],
      );

      expect(taught).toContain("base");
      expect(before).toStrictEqual([]);
    },
  );
});
