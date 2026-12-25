import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { specialtyBlueprintFixture } from "../exams/choices/_test-utils/choice-blueprint";
import { linkGoalToExamBlueprint } from "../library/exams/exam-learners";
import { getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { startLibraryLesson } from "./start-library-lesson";

describe("a goal's lesson 1 and its required questions", () => {
  it("waits for a required question found after lesson 1 was ready, while other lessons play", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const [{ lesson }, { lesson: other }] = await Promise.all([
      playableLessonFixture(),
      playableLessonFixture(),
    ]);

    const goal = await goalFixture({
      details: { answered: ["buddy"] },
      kind: "exam",
      language: "pt",
      openingLessonId: lesson.id,
      planRevealedAt: null,
      questionsLaterAt: new Date(),
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });

    const blueprint = await specialtyBlueprintFixture();

    const structure = isJsonObject(blueprint.structure) ? blueprint.structure : {};
    const subjects = Array.isArray(structure.subjects) ? structure.subjects.slice(2) : [];

    await db
      .update(tables.examBlueprints)
      .set({ structure: { ...structure, subjects } })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: goal.id }),
    ).resolves.toBe(true);

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { firstLesson: { id: lesson.id }, required: ["examChoice"] },
    });

    const start = (lessonId: string) =>
      startLibraryLesson({ input: { goalId: goal.id, timeZone: "UTC" }, lessonId });

    await expect(start(lesson.id)).resolves.toStrictEqual({ status: "setupRequired" });
    await expect(start(other.id)).resolves.toMatchObject({ status: "started" });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ openingStartedAt: null });
  });
});
