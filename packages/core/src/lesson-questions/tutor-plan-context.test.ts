import { db, eq, foundRow, tables } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { askQuestion } from "./_test-utils/ask-question";
import { buddyTarget } from "./_test-utils/buddy-target";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";

async function goalWithPlan(chapters = 1) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: Array.from({ length: chapters }, () => ({ area: "Physics", lessons: 4 })),
  });

  const { goal } = await unplannedGoalFixture({ timezone: "UTC", userId: user.id });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  return { goal, user };
}

async function askAboutPlan({ goalId, userId }: { goalId: string; userId: string }) {
  mockSession(userId);

  const created = await askQuestion({
    context: { kind: "plan" },
    question: "Which lesson should I start?",
    target: buddyTarget(goalId),
  });

  const stored = foundRow(await db.query.lessonQuestions.findFirst({ where: { id: created.id } }));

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
  it("keeps stage progress and the next block when reading a saved question", async () => {
    const { goal, user } = await goalWithPlan(2);
    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });
    const plan = readPlanSnapshot(snapshot);

    expect(plan).toMatchObject({
      stage: { lessonsDone: 0, lessonsTotal: 8 },
      today: { following: { lessons: 4, title: "Skill 2 chapter 2" } },
    });
  });

  it("stores the goal's content country and learner's home as separate English facts", async () => {
    const { goal, user } = await goalWithPlan();

    await Promise.all([
      db
        .update(tables.goals)
        .set({ contentCountry: "PT", details: { countryDependent: true }, language: "pt" })
        .where(eq(tables.goals.id, goal.id)),
      db
        .update(tables.userLearningProfiles)
        .set({ homeCountry: "DE" })
        .where(eq(tables.userLearningProfiles.userId, user.id)),
    ]);

    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });
    const plan = readPlanSnapshot(snapshot);

    expect(plan.goal.contentCountry).toBe("Portugal");
    expect(plan.learnerHomeCountry).toBe("Germany");
  });

  it("sets a language goal's content where its language is spoken, not where its reader's is", async () => {
    const { goal, user } = await goalWithPlan();

    await Promise.all([
      db
        .update(tables.goals)
        .set({ kind: "language", language: "en", targetLanguage: "pl" })
        .where(eq(tables.goals.id, goal.id)),
      db
        .update(tables.userLearningProfiles)
        .set({ homeCountry: "AU" })
        .where(eq(tables.userLearningProfiles.userId, user.id)),
    ]);

    const { snapshot } = await askAboutPlan({ goalId: goal.id, userId: user.id });
    const plan = readPlanSnapshot(snapshot);

    expect(plan.goal.contentCountry).toBe("Poland");
    expect(plan.learnerHomeCountry).toBe("Australia");
  });

  it("tells the buddy the variety a learner chose and the one lessons teach, and nothing without one", async () => {
    const [chosen, none] = await Promise.all([goalWithPlan(), goalWithPlan()]);

    await Promise.all([
      db
        .update(tables.goals)
        .set({ kind: "language", targetLanguage: "es", targetRegion: "AR" })
        .where(eq(tables.goals.id, chosen.goal.id)),
      db
        .update(tables.goals)
        .set({ kind: "language", targetLanguage: "es" })
        .where(eq(tables.goals.id, none.goal.id)),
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

    const item = await db.query.planItems.findFirst({
      orderBy: { position: "asc" },
      where: { kind: "lesson", plan: { goalId: goal.id } },
    });

    if (!item?.lessonId || !item.skillId) {
      throw new Error("Expected a planned lesson with its skill");
    }

    const planned = foundRow(await db.query.skills.findFirst({ where: { id: item.skillId } }));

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
