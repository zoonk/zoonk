import { randomUUID } from "node:crypto";
import { and, found, prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { buddyTarget } from "./_test-utils/buddy-target";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import { createLessonQuestion } from "./create-lesson-question";

async function goalWithPlan(lessons = 4) {
  const user = await userFixture();
  const library = await planLibraryFixture({ skills: [{ area: "Physics", lessons }] });
  const { goal } = await unplannedGoalFixture({ timezone: "UTC", userId: user.id });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  return { goal, user };
}

async function askAboutPlan({ goalId, userId }: { goalId: string; userId: string }) {
  mockSession(userId);

  const created = await createLessonQuestion({
    input: {
      context: { kind: "plan" },
      question: "Which lesson should I start?",
      requestId: randomUUID(),
    },
    target: buddyTarget(goalId),
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  const stored = await prisma.orm.public.LessonQuestion.where({
    id: created.question.id,
  }).firstOrThrow();

  return { raw: JSON.stringify(stored.contextSnapshot), snapshot: stored.contextSnapshot };
}

function readPlanSnapshot(value: unknown) {
  const snapshot = parseLessonQuestionContextSnapshot(value);

  if (!("today" in snapshot)) {
    throw new Error(`Expected a plan snapshot, received ${snapshot.scope.kind}`);
  }

  return snapshot;
}

describe("the plan the buddy reads", () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("keeps stage progress and the next block when reading a saved question", async () => {
    const { goal, user } = await goalWithPlan(8);
    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });
    const plan = readPlanSnapshot(snapshot);

    expect(plan).toMatchObject({
      stage: { lessonsDone: 0, lessonsTotal: 8 },
      today: { following: { lessons: 4, title: "Basics chapter 1" } },
    });
  });

  it("stores the goal's content country and learner's home as separate English facts", async () => {
    const { goal, user } = await goalWithPlan();

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          contentCountry: "PT",
          details: { countryDependent: true },
          language: "pt",
        }),
      ),
      found(
        prisma.orm.public.UserLearningProfile.where({ userId: user.id }).updateAll({
          homeCountry: "DE",
        }),
      ),
    ]);

    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });
    const plan = readPlanSnapshot(snapshot);

    expect(plan.goal.contentCountry).toBe("Portugal");
    expect(plan.learnerHomeCountry).toBe("Germany");
  });

  it("sets a language goal's content where its language is spoken, not where its reader's is", async () => {
    const { goal, user } = await goalWithPlan();

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          kind: "language",
          language: "en",
          targetLanguage: "pl",
        }),
      ),
      found(
        prisma.orm.public.UserLearningProfile.where({ userId: user.id }).updateAll({
          homeCountry: "AU",
        }),
      ),
    ]);

    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });
    const plan = readPlanSnapshot(snapshot);

    expect(plan.goal.contentCountry).toBe("Poland");
    expect(plan.learnerHomeCountry).toBe("Australia");
  });

  it("tells the buddy the variety a learner chose and the one lessons teach, and nothing without one", async () => {
    const [chosen, none] = await Promise.all([goalWithPlan(), goalWithPlan()]);

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: chosen.goal.id }).updateAll({
          kind: "language",
          targetLanguage: "es",
          targetRegion: "AR",
        }),
      ),
      found(
        prisma.orm.public.Goal.where({ id: none.goal.id }).updateAll({
          kind: "language",
          targetLanguage: "es",
        }),
      ),
    ]);

    const withVariety = await askAboutPlan({ goalId: chosen.goal.id, userId: chosen.user.id });
    const without = await askAboutPlan({ goalId: none.goal.id, userId: none.user.id });

    expect(readPlanSnapshot(withVariety.snapshot).goal.variety).toStrictEqual({
      chosen: "Spanish (Argentina)",
      lessons: "Spanish (Mexico)",
    });

    expect(readPlanSnapshot(without.snapshot).goal).not.toHaveProperty("variety");
  });

  it("shows the latest mistakes, fixed ones marked, including those on a lesson's finer skill", async () => {
    const [{ goal, user }, finer, other] = await Promise.all([
      goalWithPlan(),
      skillFixture(),
      userFixture(),
    ]);

    const item = await prisma.orm.public.PlanItem.where((row) =>
      and(
        row.kind.eq("lesson"),
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
      ),
    )
      .orderBy((row) => row.position.asc())
      .first();

    if (!item?.lessonId || !item.skillId) {
      throw new Error("Expected a planned lesson with its skill");
    }

    const planned = await prisma.orm.public.Skill.where({ id: item.skillId }).firstOrThrow();

    await Promise.all([
      lessonSkillFixture({ lessonId: item.lessonId, skillId: finer.id }),
      mistakeFixture({
        createdAt: new Date(Date.now() - 2 * MS_PER_DAY),
        skillId: planned.id,
        snapshot: { answer: "A", correctAnswer: "B", question: "Older open" },
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: new Date(Date.now() - MS_PER_DAY),
        skillId: finer.id,
        snapshot: { answer: "C", correctAnswer: "D", question: "Latest fixed" },
        status: "fixed",
        userId: user.id,
      }),
      mistakeFixture({ skillId: finer.id, snapshot: { question: "Not hers" }, userId: other.id }),
    ]);

    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });

    expect(readPlanSnapshot(snapshot).mistakes).toStrictEqual([
      { answer: "C", correctAnswer: "D", fixed: true, question: "Latest fixed", skill: finer.name },
      { answer: "A", correctAnswer: "B", question: "Older open", skill: planned.name },
    ]);
  });
});
