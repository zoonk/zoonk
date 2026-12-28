import { type CourseLevel, db, eq, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { MIN_LEVEL_CHAPTERS } from "../courses/course-levels";
import { COMPANY_WRITER } from "../courses/whole-course";
import { claimNextCourseLevel, listCoursesOwingLevels } from "./owed-course-levels";

type CourseAttrs = Parameters<typeof courseFixture>[0];

async function zoonkCourse({
  chapters = MIN_LEVEL_CHAPTERS,
  levels,
  ...attrs
}: CourseAttrs & { chapters?: number; levels: CourseLevel[] }): Promise<string> {
  const { id: organizationId } = await aiOrganizationFixture();

  const course = await courseFixture({
    isPublished: true,
    organizationId,
    outlineStatus: "completed",
    ...attrs,
  });

  await Promise.all(
    levels
      .flatMap((level) => Array.from({ length: chapters }, () => level))
      .map(async (level, position) => {
        const chapter = await libraryChapterFixture({ level });

        return courseChapterFixture({
          chapterId: chapter.id,
          courseId: course.id,
          level,
          position,
        });
      }),
  );

  return course.id;
}

describe(claimNextCourseLevel, () => {
  it("asks for the lowest missing level, and stops once a level keeps failing", async () => {
    // The least tried come first, and a sweep takes 100: other files' courses never push this one out.
    const courseId = await zoonkCourse({ levels: ["intermediate"], levelsAttempts: -1 });

    await expect(listCoursesOwingLevels()).resolves.toContain(courseId);

    await db
      .update(tables.courses)
      .set({ levelsAttempts: 7 })
      .where(eq(tables.courses.id, courseId));

    await expect(claimNextCourseLevel(courseId)).resolves.toMatchObject({
      bands: [{ level: "beginner", skills: [] }],
      courseId,
    });

    await expect(claimNextCourseLevel(courseId)).resolves.toBeNull();
    await expect(listCoursesOwingLevels()).resolves.not.toContain(courseId);
  });

  it("spends nothing on a course that isn't Zoonk's to complete, or is already whole", async () => {
    const [company, exam] = await Promise.all([organizationFixture(), examBlueprintFixture()]);

    const courseIds = await Promise.all([
      zoonkCourse({ levels: ["beginner", "intermediate", "advanced"] }),
      zoonkCourse({ levels: ["overview"] }),
      zoonkCourse({ levels: [] }),
      zoonkCourse({ examBlueprintId: exam.id, format: "exam", levels: [], runId: null }),
      zoonkCourse({ levels: ["beginner"], model: COMPANY_WRITER }),
      zoonkCourse({ levels: ["beginner"], organizationId: company.id }),
      zoonkCourse({ archivedAt: new Date(), levels: ["beginner"] }),
      zoonkCourse({ levels: ["beginner"], visibility: "private" }),
    ]);

    await expect(
      Promise.all(courseIds.map((courseId) => claimNextCourseLevel(courseId))),
    ).resolves.toStrictEqual(courseIds.map(() => null));
  });

  it("starts a course from before learning v2 at its first level, and finishes one a plan's opening began", async () => {
    const courseIds = await Promise.all([
      zoonkCourse({ levels: [], outlineStatus: null, runId: null }),
      zoonkCourse({ chapters: 1, levels: ["beginner", "intermediate"] }),
    ]);

    await expect(
      Promise.all(courseIds.map((courseId) => claimNextCourseLevel(courseId))),
    ).resolves.toMatchObject([
      { bands: [{ level: "beginner" }] },
      { bands: [{ level: "beginner" }] },
    ]);
  });
});
