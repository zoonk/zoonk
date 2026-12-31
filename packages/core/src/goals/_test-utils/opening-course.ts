import { type CourseLevel, type Skill } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { normalizeString } from "@zoonk/utils/string";

type ChapterAttrs = {
  cefrLevel?: Skill["cefrLevel"];
  lessons?: number;
  level?: CourseLevel;
  mainMode?: Skill["mainMode"];
  written?: boolean;
};

type CourseAttrs = NonNullable<Parameters<typeof courseFixture>[0]>;

async function openingChapter({
  cefrLevel = null,
  course,
  lessons: count = 2,
  level = "beginner",
  mainMode = null,
  position,
  written = true,
}: ChapterAttrs & {
  course: { id: string; language: string; targetLanguage: string | null };
  position: number;
}) {
  const { language, targetLanguage } = course;

  const [chapter, skill, lessons] = await Promise.all([
    libraryChapterFixture({ homeCourseId: course.id, outlineStatus: "completed" }),
    skillFixture({ cefrLevel, language, level, mainMode, targetLanguage }),
    Promise.all(
      Array.from({ length: count }, () =>
        libraryLessonFixture({
          contentStatus: written ? "completed" : "pending",
          language,
          level,
          targetLanguage,
        }),
      ),
    ),
  ]);

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level, position }),
    chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    ...lessons.map((lesson, index) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
    ),
    ...(written ? lessons.map((lesson) => libraryStepFixture({ lessonId: lesson.id })) : []),
  ]);

  return { chapter, lessons, skill };
}

export async function openingCourseFixture({
  chapters = [{}],
  title,
  ...attrs
}: CourseAttrs & { chapters?: ChapterAttrs[]; title: string }) {
  const organization = await aiOrganizationFixture();

  const course = await courseFixture({
    isPublished: true,
    normalizedTitle: normalizeString(title),
    organizationId: organization.id,
    title,
    ...attrs,
  });

  const placed = await Promise.all(
    chapters.map((chapter, position) => openingChapter({ ...chapter, course, position })),
  );

  return { chapters: placed, course };
}

export function italianCourseFixture({
  lessons,
  levels,
}: Pick<ChapterAttrs, "lessons"> & { levels: readonly ("A1" | "A2")[] }) {
  return openingCourseFixture({
    chapters: levels.map((cefrLevel) => ({ cefrLevel, lessons })),
    format: "language",
    language: "pt",
    targetLanguage: "it",
    title: `Italiano ${crypto.randomUUID()}`,
  });
}
