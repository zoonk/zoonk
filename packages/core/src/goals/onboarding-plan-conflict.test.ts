import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockAccountSession } from "../_test-utils/mock-session";
import { coursePlacementSitting } from "../learner/_test-utils/course-placement-sitting";
import { finishGoalPlacement } from "../learner/placement/finish-goal-placement";
import { replanWaitingGoal } from "../library/curriculum/replan-waiting-goals";
import { generatedProvenance } from "../library/items/_test-utils/generated-items";
import { createLibraryLesson } from "../library/lessons/create-library-lesson";
import { createGoalPath } from "../plans/create-goal-plan";
import { isPlanConflictError } from "../plans/plan-conflict";
import { sessionGoalFixture } from "../sessions/_test-utils/session-goal";

async function duringReplans<T>(
  goalId: string,
  lessonId: string,
  run: () => Promise<T>,
): Promise<T> {
  await replanWaitingGoal(goalId);
  const { skillId } = foundRow(await db.query.lessonSkills.findFirst({ where: { lessonId } }));
  const finished = { value: false };
  let refreshes = 0;
  const saving = run();

  const answer = Promise.allSettled([saving]).then(() => {
    finished.value = true;
  });

  async function refresh(): Promise<void> {
    if (finished.value) {
      return;
    }

    await createLibraryLesson({
      description: "A lesson from the next outline band",
      estimatedMinutes: 4,
      homeChapterId: null,
      identityKey: `test-lesson-${randomUUID()}`,
      language: "en",
      level: "beginner",
      ownerId: null,
      provenance: generatedProvenance(),
      skillIds: [skillId],
      targetLanguage: null,
      title: `Next lesson ${randomUUID()}`,
    });

    try {
      await replanWaitingGoal(goalId);
    } catch (error) {
      if (!isPlanConflictError(error)) {
        throw error;
      }
    }

    refreshes += 1;
    return refresh();
  }

  await Promise.all([answer, ...Array.from({ length: 3 }, () => refresh())]);

  expect(refreshes).toBeGreaterThan(1);

  return saving;
}

describe.each([true, false])("background re-plan bursts (guest: %s)", (isAnonymous) => {
  it("builds the plan after placement while outline bands re-plan", async () => {
    const user = await userFixture();
    await db.update(tables.users).set({ isAnonymous }).where(eq(tables.users.id, user.id));

    const { goal, lessons, skills } = await sessionGoalFixture({ lessons: 3, userId: user.id });

    mockAccountSession({ isAnonymous, user });

    await db
      .update(tables.goals)
      .set({ details: { answered: ["purpose", "level", "targetDate", "buddy"], level: "basic" } })
      .where(eq(tables.goals.id, goal.id));

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: skills.map((skill) => ({
          area: null,
          lessons: 3,
          name: skill.name,
          round: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    });

    const start = await coursePlacementSitting(
      goal.id,
      skills.map((skill) => skill.id),
    );

    await start.answerAll();

    await expect(
      duringReplans(goal.id, lessons[0]!.id, () =>
        finishGoalPlacement({ goalId: goal.id, input: { attemptId: start.attemptId } }),
      ),
    ).resolves.toMatchObject({
      completion: { knownSkillIds: [], lessonsSkipped: expect.any(Number) },
      status: "ready",
    });
  });
});
