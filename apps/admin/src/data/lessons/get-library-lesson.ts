import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { prisma } from "@zoonk/db";

const libraryLessonInclude = {
  _count: { select: { planItems: true, questionThreads: true, studyBlocks: true } },
  chapters: {
    include: {
      chapter: {
        select: {
          courses: { select: { course: { select: { id: true, title: true } }, level: true } },
          homeCourse: { select: { id: true, title: true } },
          id: true,
          title: true,
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
  homeChapter: {
    select: { homeCourse: { select: { id: true, title: true } }, id: true, title: true },
  },
  owner: { select: { email: true, id: true, name: true } },
  sentences: {
    include: { sentence: { select: { audioUrl: true, sentence: true } } },
    orderBy: { position: "asc" as const },
  },
  skills: { include: { skill: { select: { id: true, name: true } } } },
  steps: {
    include: {
      item: { select: { format: true, id: true } },
      mediaAsset: { select: { id: true, kind: true, url: true } },
      sentence: { select: { sentence: true } },
      variants: { orderBy: [{ kind: "asc" as const }, { key: "asc" as const }] },
      word: { select: { word: true } },
    },
    orderBy: { position: "asc" as const },
    where: CURRENT_STEPS,
  },
  words: {
    include: { word: { select: { audioUrl: true, word: true } } },
    orderBy: { position: "asc" as const },
  },
};

/** Attempts point at steps with SetNull, so a rewritten lesson starts over at zero. */
async function countStepAnswers(stepIds: string[]) {
  const rows = await prisma.attempt.groupBy({
    _count: { id: true },
    by: ["stepId", "isCorrect"],
    where: { stepId: { in: stepIds } },
  });

  return rows.reduce((answers, row) => {
    const stepId = row.stepId ?? "";
    const current = answers.get(stepId) ?? { correct: 0, total: 0 };

    return answers.set(stepId, {
      correct: current.correct + (row.isCorrect ? row._count.id : 0),
      total: current.total + row._count.id,
    });
  }, new Map<string, { correct: number; total: number }>());
}

type StepCountRow = { _count: { id: number }; stepId: string | null };

function countsByStep(rows: readonly StepCountRow[]): Map<string | null, number> {
  return new Map(rows.map((row) => [row.stepId, row._count.id]));
}

/** A relation `_count` would count every screen's rows, not only this lesson's. */
async function countStepRows(stepIds: string[]) {
  const where = { stepId: { in: stepIds } };

  const [answerExplanations, exampleLines, mistakes] = await Promise.all([
    prisma.answerExplanation.groupBy({ _count: { id: true }, by: ["stepId"], where }),
    prisma.stepExampleLine.groupBy({ _count: { id: true }, by: ["stepId"], where }),
    prisma.mistake.groupBy({ _count: { id: true }, by: ["stepId"], where }),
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

export const getLibraryLesson = cacheAdminData(async (lessonId: string) => {
  const lesson = await prisma.lesson.findUnique({
    include: libraryLessonInclude,
    where: { id: lessonId },
  });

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
      steps: lesson.steps.map((step) => ({ ...step, _count: stepCounts(step.id) })),
    },
  };
});

export type LibraryLessonDetail = NonNullable<Awaited<ReturnType<typeof getLibraryLesson>>>;
export type LibraryLessonStep = LibraryLessonDetail["lesson"]["steps"][number];
