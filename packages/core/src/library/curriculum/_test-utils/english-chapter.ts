import { db, tables } from "@zoonk/db";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { DEFAULT_LESSON_MINUTES } from "../../../plans/path/plan-units";

/** An English course's chapter for Portuguese speakers, whose lessons are titled and not written yet. */
export async function addEnglishChapter({
  courseId,
  lessons,
  position,
  skillIds,
  title,
  tools = [],
}: {
  courseId: string;
  lessons: number;
  position: number;
  skillIds: string[];
  title: string;
  tools?: { essential: boolean; name: string }[];
}) {
  const chapter = await libraryChapterFixture({
    language: "pt",
    targetLanguage: "en",
    title,
    tools,
  });

  const created = await Promise.all(
    Array.from({ length: lessons }, (_, index) =>
      libraryLessonFixture({
        estimatedMinutes: DEFAULT_LESSON_MINUTES,
        homeChapterId: chapter.id,
        language: "pt",
        targetLanguage: "en",
        title: `${title} ${index + 1}`,
      }),
    ),
  );

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId, level: "beginner", position }),
    db
      .insert(tables.chapterSkills)
      .values(skillIds.map((skillId) => ({ chapterId: chapter.id, skillId }))),
    ...created.map((lesson, index) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
    ),
  ]);

  return chapter;
}
