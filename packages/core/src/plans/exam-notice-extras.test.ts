import { db, foundRow, matching, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { EXAM_FIXTURE_DATE } from "./_test-utils/read-plan-screen";
import { createSetUpGoalPlan } from "./_test-utils/set-up-plan";
import { applyNoticeGraph } from "./apply-notice-graph";
import { changeGoalPath } from "./change-goal-plan";
import { parsePlanGraph, parsePlanSettings } from "./path/plan-state";

async function createExam({
  strategyLessons = 5,
  targetDate = "2020-10-05",
}: {
  strategyLessons?: number;
  targetDate?: string;
}) {
  const [blueprint, user, library] = await Promise.all([
    examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [],
        noticeUrl: "https://example.org/official-guide",
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2020,
      },
      structure: {
        formats: [],
        mock: null,
        rules: [],
        subjects: [
          {
            citation: { passage: "", sourceId: "notice" },
            name: "Math",
            questions: 1,
            topics: ["Fractions"],
            weight: 1,
          },
        ],
      },
    }),
    userFixture(),
    planLibraryFixture({
      skills: [
        { area: "Math", lessons: 1 },
        { area: "Exam strategy", lessons: strategyLessons },
        { area: "Logic", lessons: 1 },
      ],
    }),
  ]);

  const [math, strategy, logic] = library.graph.skills;

  if (!math || !strategy || !logic) {
    throw new Error("Expected math, strategy and logic");
  }

  const { goal, plan } = await unplannedGoalFixture({
    details: { placementDeclined: true },
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: "2020-09-29" },
    targetDate: new Date(targetDate),
    timezone: "UTC",
    userId: user.id,
  });

  await createSetUpGoalPlan({
    goalId: goal.id,
    graph: { ...library.graph, skills: [math, logic] },
  });

  mockSession(user.id);

  const reading = {
    blueprintId: blueprint.id,
    goalId: goal.id,
    graph: {
      extraSkills: [strategy],
      skills: [
        { ...math, topics: ["Fractions"] },
        { ...logic, topics: [] },
      ],
    },
  };

  await expect(applyNoticeGraph(reading)).resolves.toBe(true);

  const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

  expect(parsePlanGraph(saved.graph).skills.map((skill) => skill.skillId)).toStrictEqual([
    math.skillId,
  ]);

  const operations = [{ kind: "setExtras" as const, skillIds: [strategy.skillId] }];

  return { operations, plan, reading, strategy };
}

describe("exam strategy after a notice lands", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(EXAM_FIXTURE_DATE);
  });

  afterEach(() => vi.useRealTimers());

  it("keeps accepted extra lessons at the next notice landing", async () => {
    const { operations, plan, reading, strategy } = await createExam({});

    await expect(
      changeGoalPath({ goalId: reading.goalId, input: { operations } }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(
      applyNoticeGraph({
        ...reading,
        droppedSkillIds: [strategy.skillId],
        graph: {
          ...reading.graph,
          extraSkills: [],
          skills: reading.graph.skills.map((skill) => ({
            ...skill,
            name: `${skill.name} updated`,
          })),
        },
      }),
    ).resolves.toBe(true);

    const after = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(parsePlanGraph(after.graph).extraSkills).toStrictEqual([strategy]);
    expect(parsePlanSettings(after.settings).extras).toStrictEqual([strategy.skillId]);

    await expect(
      db.$count(
        tables.planItems,
        matching.planItems({
          kind: "lesson",
          planId: plan.id,
          skillId: strategy.skillId,
          status: "todo",
        }),
      ),
    ).resolves.toBe(5);

    const notices = await db.query.planChanges.findMany({
      columns: { payload: true },
      where: { kind: "noticeChanged", planId: plan.id },
    });

    expect(notices).toMatchObject([
      { payload: { pathEffect: { topics: expect.arrayContaining(["Logic"]) } } },
    ]);
  });

  it("stores the notice's extra", async () => {
    const { plan, strategy } = await createExam({});

    const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(parsePlanGraph(saved.graph).extraSkills).toStrictEqual([strategy]);
  });
});
