import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { getLessonGenerationState } from "../library/generation/lesson-generation-state";
import { getLessonWaitingState } from "../lookahead/get-lesson-waiting-state";
import { signedInCourseGoal } from "../view-models/_test-utils/course-goal";
import { setupPlayableLesson } from "./_test-utils/playable-lesson-setup";
import { getLessonVisit } from "./get-lesson-progress";
import { getLibraryLessonOutline, getPlayableLibraryLesson } from "./get-playable-library-lesson";

describe("lesson render reads", () => {
  it.each(["playable", "outline", "progress", "generation"] as const)(
    "reads %s without writing",
    async (name) => {
      const { plan, skills } = await signedInCourseGoal();
      const { lesson } = await playableLessonFixture();

      await Promise.all([
        planItemFixture({ lessonId: lesson.id, planId: plan.id }),
        lessonSkillFixture({ lessonId: lesson.id, skillId: skills[0]!.id }),
      ]);

      const input = { lessonId: lesson.id };

      const readers = {
        generation: () => getLessonGenerationState(lesson.id),
        outline: () => getLibraryLessonOutline(input),
        playable: () => getPlayableLibraryLesson(input),
        progress: () => getLessonVisit(input),
      };

      const counts = await countDatabaseStatements<unknown>(readers[name]);

      expect(counts.writes).toBe(0);

      const expected = {
        generation: { status: "ready" },
        outline: expect.objectContaining({ id: lesson.id }),
        playable: expect.objectContaining({ status: "ready" }),
        progress: { resume: [], saved: false },
      };

      expect(counts.result).toStrictEqual(expected[name]);
    },
  );

  it("reads alternatives without writing while a lesson has not been generated", async () => {
    await signedInCourseGoal();
    const lesson = await libraryLessonFixture();

    const counts = await countDatabaseStatements(() =>
      getLessonWaitingState({ lessonId: lesson.id }),
    );

    expect(counts.writes).toBe(0);
    expect(counts.result).toMatchObject({ state: { status: "notStarted" }, status: "ready" });
  });

  it("reads a language lesson with what the chosen goal skips", async () => {
    const { lesson, user } = await setupPlayableLesson({
      steps: ["explanation", "typedAnswer", "summary"],
    });

    const [goal] = await Promise.all([
      goalFixture({ kind: "language", language: "pt", targetLanguage: "en", userId: user.id }),
      db
        .update(tables.lessons)
        .set({ language: "pt", targetLanguage: "en" })
        .where(eq(tables.lessons.id, lesson.id))
        .returning()
        .then(foundRow),
    ]);

    await Promise.all([
      planFixture({ goalId: goal.id, settings: { skippedActivities: ["writing"] } }),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    const counts = await countDatabaseStatements(() =>
      getPlayableLibraryLesson({ lessonId: lesson.id }),
    );

    expect(counts.writes).toBe(0);

    expect(
      counts.result?.status === "ready"
        ? counts.result.lesson.steps.map((step) => step.kind)
        : null,
    ).toStrictEqual(["explanation", "summary"]);
  });
});
