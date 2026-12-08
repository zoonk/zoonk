import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { EGE_ROW } from "../../exams/words/_test-utils/ege-exam";
import { loadLessonExams, loadLessonShortAnswers } from "./lesson-exams";

describe(loadLessonExams, () => {
  it("prepares a shared lesson for its English exam when another goal lacks words", async () => {
    const [course, user, english, unworded] = await Promise.all([
      courseFixture(),
      userFixture(),
      examBlueprintFixture({ name: "English test" }),
      examBlueprintFixture(EGE_ROW),
    ]);

    await Promise.all(
      [english, unworded].map((exam) =>
        goalFixture({
          examBlueprintId: exam.id,
          kind: "exam",
          language: "en",
          primaryCourseId: course.id,
          userId: user.id,
        }),
      ),
    );

    const input = {
      chapterId: null,
      courseId: course.id,
      language: "en",
      lessonId: crypto.randomUUID(),
    };

    await expect(loadLessonExams(input)).resolves.toMatchObject([{ name: "English test" }]);
    await expect(loadLessonShortAnswers(input)).resolves.toBe(false);
  });
});
