import { db, foundRow, matching, tables } from "@zoonk/db";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { getCoursePathExample, getExamChapterAreas } from "./course-plan-example";

describe(getExamChapterAreas, () => {
  it("keeps the published exam subjects when the course has no scheduled sitting", async () => {
    const { chapters, course } = await catalogCourseFixture({
      format: "exam",
      lessonCounts: [1, 1],
    });

    const areas = chapters.map(({ id }, index) => [id, index === 0 ? "Math" : "Physics"] as const);

    await Promise.all(
      areas.map(([chapterId, area]) =>
        db
          .update(tables.courseChapters)
          .set({ area })
          .where(matching.courseChapters({ chapterId, courseId: course.id }))
          .returning()
          .then(foundRow),
      ),
    );

    const { result, writes } = await countDatabaseStatements(() => getCoursePathExample(course));

    expect(writes).toBe(0);
    expect(result).toStrictEqual({ chapterAreas: new Map(areas) });
    await expect(getExamChapterAreas(course)).resolves.toStrictEqual(new Map(areas));
  });
});
