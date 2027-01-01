import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { playableMistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { listCurrentUserCompletedLessons } from "../../completed-lessons/list-current-user-completed-lessons";
import { listCurrentUserMistakes } from "../../mistakes/list-current-user-mistakes";
import { pathGoalFixture, pick } from "../../stops/_test-utils/path-goal";
import { getPractice } from "./get-practice";
import { practiceViewSchema } from "./practice-contract";

async function readPractice(goalId?: string) {
  const result = await getPractice({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Expected Practice, got ${result.status}`);
  }

  return practiceViewSchema.parse(result.practice);
}

describe(getPractice, () => {
  it("counts what the notebook and the learner's lessons list for the goal", async () => {
    const { goal, lessons, skills } = await pathGoalFixture();
    const lesson = pick(lessons, 0);

    await Promise.all([
      // Finished twice, it's still one lesson.
      ...["2026-09-28T10:00:00Z", "2026-09-29T10:00:00Z"].map((endedAt) =>
        learningEventFixture({
          contentIds: { lessonId: lesson.id },
          endedAt: new Date(endedAt),
          goalId: goal.id,
          kind: "lesson",
          lessonKind: "library",
          localDate: new Date(`${endedAt.slice(0, 10)}T00:00:00Z`),
          userId: goal.userId,
        }),
      ),
      playableMistakeFixture({ skillId: pick(skills, 0).id, userId: goal.userId }),
    ]);

    const [practice, notebook, finished] = await Promise.all([
      readPractice(goal.id),
      listCurrentUserMistakes({ goalId: goal.id, limit: 50, offset: 0, status: "open" }),
      listCurrentUserCompletedLessons({ goalId: goal.id, limit: 50, offset: 0 }),
    ]);

    expect(practice).toMatchObject({ calls: null, goalId: goal.id, mock: null });

    expect(practice.mistakes.count).toBe(
      notebook.status === "ready" ? notebook.mistakes.length : null,
    );

    expect(practice.mistakes.count).toBe(1);

    expect(practice.lessons).toStrictEqual({
      count: finished.status === "ready" ? finished.lessons.length : null,
    });

    expect(practice.lessons).toStrictEqual({ count: 1 });
  });

  it("lists the exam's page for an exam", async () => {
    const { goal } = await pathGoalFixture({ goal: { kind: "exam" } });

    await expect(readPractice(goal.id)).resolves.toMatchObject({ exam: true });
  });

  it("lists calls for a language, before the first one too", async () => {
    const { goal } = await languageGoalFixture();
    mockSession(goal.userId);

    await expect(readPractice(goal.id)).resolves.toMatchObject({
      calls: { count: 0 },
      lessons: null,
    });
  });

  it("counts everything of the learner's without a goal, and answers nobody about another's", async () => {
    const other = await pathGoalFixture({ signIn: false });
    const user = await userFixture();
    mockSession(user.id);

    await expect(readPractice()).resolves.toMatchObject({ goalId: null, mistakes: { count: 0 } });

    await expect(getPractice({ goalId: other.goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
