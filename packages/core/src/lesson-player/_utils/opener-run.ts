import "server-only";
import { type LearningEvent, type TransactionClient, db, jsonAt } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { BROUGHT_BACK_BY } from "../../mistakes/practice-answer";
import { MAX_MISSES_PER_SCREEN } from "./answer-recording";
import { findOpenedRun, hasFinishedLesson } from "./lesson-runs";

export type OpenedRun = { lessonId: string; run: LearningEvent };

type SourceLesson = { id: string; language: string; targetLanguage: string | null };

/**
 * Whether a screen of one lesson may open another: the learner finished the screen's own, and both
 * are between the same two languages.
 */
export async function canOpenLesson({
  learner,
  lesson,
  openedId,
}: {
  learner: LearnerScope;
  lesson: SourceLesson;
  openedId: string;
}): Promise<boolean> {
  if (openedId === lesson.id || !lesson.targetLanguage) {
    return false;
  }

  const [opened, isFinished] = await Promise.all([
    db.query.lessons.findFirst({
      columns: { id: true },
      where: { id: openedId, language: lesson.language, targetLanguage: lesson.targetLanguage },
    }),
    hasFinishedLesson({ ...learner, lessonId: lesson.id }),
  ]);

  return opened !== undefined && isFinished;
}

export async function findOpenerRun({
  learner,
  lesson,
  runId,
}: {
  learner: LearnerScope;
  lesson: SourceLesson;
  runId: string;
}): Promise<OpenedRun | null> {
  const opened = await findOpenedRun({ ...learner, runId });

  return opened && (await canOpenLesson({ learner, lesson, openedId: opened.lessonId }))
    ? opened
    : null;
}

/** An answer that already settled the opener in this run: a right one, or its last miss. */
export async function findClosingOpenerAnswer({
  client,
  opened: { lessonId, run },
  stepId,
  userId,
}: {
  client: TransactionClient;
  opened: { lessonId: string; run: Pick<LearningEvent, "startedAt"> };
  stepId: string;
  userId: string;
}): Promise<string | null> {
  const answers = await client.query.attempts.findMany({
    columns: { id: true, isCorrect: true },
    where: {
      RAW: (row) => jsonAt(row.answer, [BROUGHT_BACK_BY]).eq(lessonId),
      answeredAt: { gte: run.startedAt },
      stepId,
      userId,
    },
  });

  const right = answers.find((answer) => answer.isCorrect);
  const last = answers.length >= MAX_MISSES_PER_SCREEN ? answers.at(-1) : undefined;

  return (right ?? last)?.id ?? null;
}
