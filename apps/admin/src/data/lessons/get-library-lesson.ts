import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { toLessonIcon } from "@zoonk/core/library/icons/to-lesson-icon";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { count, db, eq, inArray, tables } from "@zoonk/db";

const libraryLessonInclude = {
  with: {
    chapters: {
      orderBy: { createdAt: "asc" },
      with: {
        chapter: {
          columns: { id: true, title: true },
          with: {
            courses: {
              columns: { level: true },
              with: { course: { columns: { id: true, title: true } } },
            },
            homeCourse: { columns: { id: true, title: true } },
          },
        },
      },
    },
    homeChapter: {
      columns: { id: true, title: true },
      with: { homeCourse: { columns: { id: true, title: true } } },
    },
    icon: { columns: { name: true, smallUrl: true, url: true } },
    owner: { columns: { email: true, id: true, name: true } },
    sentences: {
      orderBy: { position: "asc" },
      with: { sentence: { columns: { audioUrl: true, sentence: true } } },
    },
    skills: { with: { skill: { columns: { id: true, name: true } } } },
    steps: {
      orderBy: { position: "asc" },
      where: CURRENT_STEPS,
      with: {
        item: { columns: { format: true, id: true } },
        mediaAsset: { columns: { id: true, kind: true, url: true } },
        sentence: { columns: { sentence: true } },
        word: { columns: { word: true } },
      },
    },
    words: {
      orderBy: { position: "asc" },
      with: { word: { columns: { audioUrl: true, word: true } } },
    },
  },
} as const;

/** Attempts point at steps with SetNull, so a rewritten lesson starts over at zero. */
async function countStepAnswers(stepIds: string[]) {
  const rows = await db
    .select({
      isCorrect: tables.attempts.isCorrect,
      stepId: tables.attempts.stepId,
      total: count(),
    })
    .from(tables.attempts)
    .where(inArray(tables.attempts.stepId, stepIds))
    .groupBy(tables.attempts.stepId, tables.attempts.isCorrect);

  return rows.reduce((answers, row) => {
    const stepId = row.stepId ?? "";
    const current = answers.get(stepId) ?? { correct: 0, total: 0 };

    return answers.set(stepId, {
      correct: current.correct + (row.isCorrect ? row.total : 0),
      total: current.total + row.total,
    });
  }, new Map<string, { correct: number; total: number }>());
}

export async function getLibraryLesson(lessonId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [lesson, planItems, questionThreads, studyBlocks] = await Promise.all([
    db.query.lessons.findFirst({ ...libraryLessonInclude, where: { id: lessonId } }),
    db.$count(tables.planItems, eq(tables.planItems.lessonId, lessonId)),
    db.$count(
      tables.lessonQuestionThreads,
      eq(tables.lessonQuestionThreads.libraryLessonId, lessonId),
    ),
    db.$count(tables.studySessionBlocks, eq(tables.studySessionBlocks.lessonId, lessonId)),
  ]);

  if (!lesson) {
    return null;
  }

  const stepIds = lesson.steps.map((step) => step.id);

  return {
    answers: await countStepAnswers(stepIds),
    lesson: {
      ...lesson,
      cover: lesson.icon && { name: lesson.icon.name, picture: toLessonIcon(lesson.icon) },
      totals: { planItems, questionThreads, studyBlocks },
    },
  };
}

export type LibraryLessonDetail = NonNullable<Awaited<ReturnType<typeof getLibraryLesson>>>;
export type LibraryLessonStep = LibraryLessonDetail["lesson"]["steps"][number];
