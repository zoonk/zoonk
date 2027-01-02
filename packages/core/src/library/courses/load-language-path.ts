import "server-only";
import { type CourseLevel, asc, db } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { schoolLanguageId } from "../curriculum/school-language-id";
import { loadLessonCovers } from "../lessons/lesson-covers";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { listClaimed } from "../official-units/writing-rows";
import { type CourseLesson } from "./load-course-lessons";

export type LanguageLesson = CourseLesson & {
  chapterId: string;
  chapterTitle: string;
  /** Our checks held it back, so everybody goes on to the next one until our team puts it right. */
  isHeld: boolean;
  level: CourseLevel;
  ready: boolean;
};
export type LanguagePath = {
  courseId: string;
  stage: "youngTeens" | null;
  language: string;
  targetLanguage: string;
  lessons: LanguageLesson[];
};

export async function readAdultLanguages({ targetLanguage }: { targetLanguage?: string }) {
  return db.query.courses.findMany({
    columns: { id: true, language: true, targetLanguage: true },
    orderBy: { createdAt: "asc" },
    where: {
      audience: { isNull: true },
      country: { isNull: true },
      format: "language",
      organization: { slug: AI_ORG_SLUG },
      stage: { isNull: true },
      targetLanguage: targetLanguage ?? { isNotNull: true },
      visibility: "public",
    },
  });
}
export type AdultLanguages = Awaited<ReturnType<typeof readAdultLanguages>>;
export function languageCourseId(
  language: string,
  targetLanguage: string,
  adult: AdultLanguages | null,
) {
  if (!adult) {
    return schoolLanguageId(language, targetLanguage);
  }

  return (
    adult.find((row) => row.language === language && row.targetLanguage === targetLanguage)?.id ??
    schoolLanguageId(language, targetLanguage, null)
  );
}

export async function readSchoolLanguageLesson(lessonId: string) {
  const course = await db.query.courses.findFirst({
    columns: { id: true },
    orderBy: { createdAt: "asc" },
    where: {
      courseChapters: { chapter: { lessons: { lessonId } } },
      format: "language",
      organization: { slug: AI_ORG_SLUG },
      userId: { isNull: true },
      visibility: "public",
    },
  });

  return course ? { courseId: course.id } : null;
}

/** Keep gaps in the outline. A later lesson can be ready because another class started there. */
export async function loadLanguagePath(courseId: string): Promise<LanguagePath | null> {
  const course = await db.query.courses.findFirst({
    columns: { language: true, outlineStatus: true, stage: true, targetLanguage: true },
    where: {
      format: "language",
      id: courseId,
      organization: { slug: AI_ORG_SLUG },
      userId: { isNull: true },
      visibility: "public",
    },
    // copied-on-purpose: Drizzle types a query by what it says, and each reads its own columns.
    with: {
      courseChapters: {
        columns: { level: true },
        orderBy: (row) => [asc(row.level), asc(row.position)],
        with: {
          chapter: {
            columns: { id: true, title: true },
            with: {
              lessons: {
                columns: {},
                orderBy: { position: "asc" },
                with: {
                  lesson: {
                    columns: {
                      contentStatus: true,
                      estimatedMinutes: true,
                      id: true,
                      setAsideAt: true,
                      stage: true,
                      targetLanguage: true,
                      title: true,
                    },
                    with: { steps: { columns: { id: true }, limit: 1, where: CURRENT_STEPS } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!course?.targetLanguage || (course.stage !== null && course.stage !== "youngTeens")) {
    return null;
  }

  const { language, targetLanguage } = course;

  const all = course.courseChapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lesson }) => lesson),
  );

  const unwritten = all.filter(({ contentStatus }) => contentStatus !== "completed");

  const [covers, claimed] = await Promise.all([
    loadLessonCovers({ lessonIds: all.map(({ id }) => id) }),
    listClaimed({ itemIds: unwritten.map(({ id }) => id), language, stage: course.stage }),
  ]);

  const stopped = new Set(
    claimed.filter(({ state }) => state === "stopped").map(({ itemId }) => itemId),
  );

  return {
    courseId,
    language,
    lessons:
      course.outlineStatus === "completed"
        ? course.courseChapters.flatMap(({ chapter, level }) =>
            chapter.lessons.map(({ lesson }) => ({
              chapterId: chapter.id,
              chapterTitle: chapter.title,
              id: lesson.id,
              isHeld: lesson.setAsideAt !== null || stopped.has(lesson.id),
              level,
              minutes: lesson.estimatedMinutes,
              picture: covers.get(lesson.id)?.picture ?? null,
              ready:
                lesson.stage === course.stage &&
                lesson.targetLanguage === targetLanguage &&
                lesson.setAsideAt === null &&
                lesson.contentStatus === "completed" &&
                lesson.steps.length > 0,
              title: lesson.title,
            })),
          )
        : [],
    stage: course.stage,
    targetLanguage,
  };
}
