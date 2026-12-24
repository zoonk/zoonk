import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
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

type StepCountRow = { stepId: string | null; total: number };

function countsByStep(rows: readonly StepCountRow[]): Map<string | null, number> {
  return new Map(rows.map((row) => [row.stepId, row.total]));
}

/** A relation `totals` would count every screen's rows, not only this lesson's. */
async function countStepRows(stepIds: string[]) {
  const [answerExplanations, exampleLines, mistakes] = await Promise.all([
    db
      .select({ stepId: tables.answerExplanations.stepId, total: count() })
      .from(tables.answerExplanations)
      .where(inArray(tables.answerExplanations.stepId, stepIds))
      .groupBy(tables.answerExplanations.stepId),
    db
      .select({ stepId: tables.stepExampleLines.stepId, total: count() })
      .from(tables.stepExampleLines)
      .where(inArray(tables.stepExampleLines.stepId, stepIds))
      .groupBy(tables.stepExampleLines.stepId),
    db
      .select({ stepId: tables.mistakes.stepId, total: count() })
      .from(tables.mistakes)
      .where(inArray(tables.mistakes.stepId, stepIds))
      .groupBy(tables.mistakes.stepId),
  ]);

  const counts = {
    answerExplanations: countsByStep(answerExplanations),
    exampleLines: countsByStep(exampleLines),
    mistakes: countsByStep(mistakes),
  };

  return (stepId: string) => ({
    answerExplanations: counts.answerExplanations.get(stepId) ?? 0,
    exampleLines: counts.exampleLines.get(stepId) ?? 0,
    mistakes: counts.mistakes.get(stepId) ?? 0,
  });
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

  const [answers, stepCounts] = await Promise.all([
    countStepAnswers(stepIds),
    countStepRows(stepIds),
  ]);

  return {
    answers,
    lesson: {
      ...lesson,
      steps: lesson.steps.map((step) => ({ ...step, totals: stepCounts(step.id) })),
      totals: { planItems, questionThreads, studyBlocks },
    },
  };
}

export type LibraryLessonDetail = NonNullable<Awaited<ReturnType<typeof getLibraryLesson>>>;
export type LibraryLessonStep = LibraryLessonDetail["lesson"]["steps"][number];
