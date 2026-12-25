import { db, eq, foundRow, type Lesson, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { getCourseTestKey } from "../../library/lessons/course-test/course-test-identity";

type Course = { isOurs?: boolean; organizationId: string };

export async function courseOf(
  lessons: readonly Pick<Lesson, "id">[],
  { isOurs = false, organizationId }: Course,
) {
  const visibility = isOurs ? "public" : "private";

  const [course, chapter] = await Promise.all([
    courseFixture({ isPublished: true, organizationId, visibility }),
    libraryChapterFixture({ outlineStatus: "completed", visibility: "public" }),
  ]);

  const last = lessons.at(-1);

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
    ...lessons.map(({ id: lessonId }, position) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId, position }),
    ),
    last &&
      db
        .update(tables.lessons)
        .set({ identityKey: getCourseTestKey({ id: course.id, organizationId }) })
        .where(eq(tables.lessons.id, last.id))
        .returning()
        .then(foundRow),
  ]);

  return course;
}

const TITLES = ["The day decides", "Say no and still help", "What do you offer?"] as const;

export async function writtenCourse(organizationId: string) {
  const made = await Promise.all(
    TITLES.map((title) =>
      playableLessonFixture({
        lesson: { language: "en", organizationId, title, visibility: "private" },
        steps: ["explanation", "check", "multipleChoice"],
      }),
    ),
  );

  const course = await courseOf(
    made.map(({ lesson }) => lesson),
    { organizationId },
  );

  return {
    courseId: course.id,
    lessons: made.map(({ lesson, steps }) => ({ id: lesson.id, steps })),
  };
}
