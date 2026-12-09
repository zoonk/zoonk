import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { markPlanItemsTestedOut } from "../learner/_utils/known-skills";
import { examStructureSchema } from "../library/exams/blueprint-contract";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { parsePlanChangePayload } from "./_utils/plan-change-payload";
import { createGoalPath } from "./create-goal-plan";

/** A Monday in 2020, before the learning events other tests write, so nobody's pace moves it. */
const NOW = new Date("2020-09-28T12:00:00Z");

const AREAS = ["Matemática", "Natureza", "Humanas"] as const;

const citation = { passage: "Conteúdo programático", sourceId: "notice" };

const SKILLS = AREAS.flatMap((area) => [
  { area, lessons: 6, phase: 0, topic: `${area}: fundamentos` },
  { area, lessons: 6, phase: 1, topic: `${area}: aplicação` },
]);

async function setup({
  daysAway,
  mockMinutes = null,
  lessonMinutes = 3,
}: {
  daysAway: number;
  mockMinutes?: number | null;
  lessonMinutes?: number;
}) {
  const user = await userFixture();

  const blueprint = await examBlueprintFixture({
    structure: examStructureSchema.parse({
      formats: [],
      mock:
        mockMinutes === null
          ? null
          : {
              adaptive: false,
              citations: [citation],
              order: null,
              scoring: { description: "Correct answers", method: "raw" },
              sections: [],
              timeLimitMinutes: mockMinutes,
              totalQuestions: 30,
            },
      rules: [],
      subjects: AREAS.map((area) => ({
        citation,
        name: area,
        questions: 10,
        topics: SKILLS.filter((skill) => skill.area === area).map((skill) => skill.topic),
        weight: null,
      })),
    }),
  });

  const library = await planLibraryFixture({ phases: ["Basics", "Further"], skills: SKILLS });

  await prisma.lesson.updateMany({
    data: { estimatedMinutes: lessonMinutes },
    where: { id: { in: library.lessons.map((lesson) => lesson.id) } },
  });

  const graph = {
    ...library.graph,
    skills: library.graph.skills.map((skill, index) => ({
      ...skill,
      topics: [SKILLS[index]?.topic ?? ""],
    })),
  };

  const { goal, plan } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date(NOW.getTime() + daysAway * 86_400_000),
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph });
  mockSession(user.id);

  return { goal, library, plan };
}

async function plannedTopics({
  library,
  planId,
}: {
  library: { skills: readonly { id: string }[] };
  planId: string;
}): Promise<Set<string>> {
  const items = await prisma.planItem.findMany({ where: { kind: "lesson", planId } });
  const skillIds = new Set(items.flatMap((item) => (item.skillId ? [item.skillId] : [])));

  return new Set(
    library.skills.flatMap((skill, index) =>
      skillIds.has(skill.id) ? [SKILLS[index]?.topic ?? ""] : [],
    ),
  );
}

describe("a change the learner didn't make names the topics it moves", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2020-09-28T00:00:00Z"),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("names the topics the learner tested out of", async () => {
    const { goal, library, plan } = await setup({
      daysAway: 14,
      lessonMinutes: 7,
      mockMinutes: 30,
    });

    const before = await plannedTopics({ library, planId: plan.id });
    const [known] = library.skills;

    expect(before.has("Matemática: fundamentos")).toBe(true);
    expect(before.has("Matemática: aplicação")).toBe(false);

    expect([...before].toSorted()).toStrictEqual(
      AREAS.map((area) => `${area}: fundamentos`).toSorted(),
    );

    if (!known) {
      throw new Error("The library has no skills.");
    }

    const { items } = await loadGoalPlan(goal.id);

    await markPlanItemsTestedOut({
      goalId: goal.id,
      items,
      knownSkillIds: new Set([known.id]),
      testedOutAt: NOW,
      timeZone: "UTC",
    });

    const result = await prisma.planChange.findFirstOrThrow({
      where: { kind: "testedOut", planId: plan.id },
    });

    expect(parsePlanChangePayload(result.payload).pathEffect?.topics).toContain(
      "Matemática: fundamentos",
    );
  });
});
