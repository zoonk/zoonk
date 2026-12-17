import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { openingCourseFixture } from "../goals/_test-utils/opening-course";
import { listGoalSampleLessons } from "./goal-sample-lessons";

const language = "xh";

async function followedCourses() {
  const follower = await userFixture();

  const [spanish, physics] = await Promise.all([
    openingCourseFixture({ format: "language", language, targetLanguage: "es", title: "Spanish" }),
    openingCourseFixture({ language, title: "Physics" }),
  ]);

  await Promise.all([
    goalFixture({ kind: "language", primaryCourseId: spanish.course.id, userId: follower.id }),
    goalFixture({ kind: "learn", primaryCourseId: physics.course.id, userId: follower.id }),
  ]);

  return { physics, spanish };
}

function openingSkill(course: { id: string; title: string }) {
  const skill = { area: "", description: "", estimatedLessons: 1, level: "beginner" };

  return {
    course: { countrySpecific: false, id: course.id, key: course.id, title: course.title },
    skill: { ...skill, id: course.id, key: course.id, name: course.title },
  };
}

async function titles(goalId: string) {
  const result = await listGoalSampleLessons({ goalId, language });
  return result.status === "ready" ? result.lessons.map(({ course }) => course.title) : result;
}

describe(listGoalSampleLessons, () => {
  it("leaves a waiting goal's own course out of the lessons to try, before its plan names it too", async () => {
    const { physics, spanish } = await followedCourses();
    const learner = await userFixture();
    mockSession(learner.id);

    const [physicsGoal, spanishGoal] = await Promise.all([
      goalFixture({
        kind: "learn",
        openingSkill: openingSkill(physics.course),
        userId: learner.id,
      }),
      goalFixture({ kind: "language", targetLanguage: "es", userId: learner.id }),
    ]);

    await expect(titles(physicsGoal.id)).resolves.toStrictEqual([spanish.course.title]);
    await expect(titles(spanishGoal.id)).resolves.toStrictEqual([physics.course.title]);
  });

  it("reads only the learner's own goal", async () => {
    const [owner, learner] = await Promise.all([userFixture(), userFixture()]);
    const other = await goalFixture({ userId: owner.id });
    mockSession(learner.id);

    await expect(listGoalSampleLessons({ goalId: other.id, language })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
