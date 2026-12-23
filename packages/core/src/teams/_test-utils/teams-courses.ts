import { randomUUID } from "node:crypto";
import { type GenerationStatus, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";

/** A course with one chapter for each list of lessons. A company's is private, the library's is public. */
export async function makeCourse({
  chapters = [["The day decides", "Say no and still help"]],
  contentStatus = "completed",
  language = "en",
  organizationId,
}: {
  chapters?: readonly (readonly string[])[];
  contentStatus?: GenerationStatus;
  language?: string;
  /** Null: Zoonk's library. */
  organizationId: string | null;
}) {
  const visibility = organizationId ? ("private" as const) : ("public" as const);
  const library = organizationId ? null : await aiOrganizationFixture();

  const course = await courseFixture({
    isPublished: organizationId === null,
    language,
    organizationId: organizationId ?? library?.id,
    slug: `course-${randomUUID()}`,
    title: "Refunds after 30 days",
    visibility,
  });

  const made = await Promise.all(
    chapters.map(async (titles, position) => {
      const chapter = await libraryChapterFixture({
        homeCourseId: course.id,
        language,
        organizationId,
        outlineStatus: "completed",
        visibility,
      });

      await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position });

      const lessons = await Promise.all(
        titles.map(async (title, place) => {
          const lesson = await libraryLessonFixture({
            contentStatus,
            homeChapterId: chapter.id,
            language,
            organizationId,
            title,
            visibility,
          });

          await chapterLessonFixture({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position: place,
          });

          return lesson;
        }),
      );

      return { chapterId: chapter.id, lessonIds: lessons.map(({ id }) => id) };
    }),
  );

  return {
    chapterIds: made.map(({ chapterId }) => chapterId),
    courseId: course.id,
    lessonIds: made.flatMap(({ lessonIds }) => lessonIds),
  };
}

export function readHolds(organizationId: string) {
  return prisma.brandHold.findMany({ orderBy: { createdAt: "asc" }, where: { organizationId } });
}
