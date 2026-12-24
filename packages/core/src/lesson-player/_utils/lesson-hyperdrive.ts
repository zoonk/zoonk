import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { scoreAnswers } from "../../sessions/brain-power";
import { loadStudySessionAnswers } from "../../sessions/score-lesson-answers";
import { type LibraryLessonRun } from "../contract";
import { findFirstOpening } from "./site-study";

type LessonQuestionRow = { id: string; itemId: string | null };

/** Returns null for someone else's session or one without this lesson; stale links still play outside it. */
export async function findLessonStudySessionId({
  lessonId,
  studySessionId,
  userId,
}: {
  lessonId: string;
  studySessionId: string | undefined;
  userId: string;
}): Promise<string | null> {
  if (!studySessionId) {
    return null;
  }

  const session = await prisma.orm.public.StudySession.where((row) =>
    and(
      row.blocks.some((block) => and(block.lessonId.eq(lessonId), block.status.eq("active"))),
      row.id.eq(studySessionId),
      row.userId.eq(userId),
    ),
  )
    .select("id")
    .first();

  return session?.id ?? null;
}

async function getKnownStepIds({
  before,
  since,
  steps,
  userId,
}: {
  before: Date;
  since?: Date;
  steps: readonly LessonQuestionRow[];
  userId: string;
}): Promise<string[]> {
  const itemIds = steps.flatMap((step) => (step.itemId ? [step.itemId] : []));

  const rightAnswers = await prisma.orm.public.Attempt.where({ isCorrect: true, userId })
    .where((attempt) =>
      or(attempt.stepId.in(steps.map((step) => step.id)), attempt.itemId.in(itemIds)),
    )
    .where((attempt) => attempt.answeredAt.lt(before))
    .with((attempts) => since && attempts.where((attempt) => attempt.answeredAt.gte(since)))
    .select("itemId", "stepId")
    .distinct("itemId", "stepId")
    .all();

  const known = new Set(rightAnswers.flatMap((answer) => [answer.itemId, answer.stepId]));

  return steps
    .filter((step) => known.has(step.id) || (step.itemId !== null && known.has(step.itemId)))
    .map((step) => step.id);
}

/** Uses the streak and known screens from run start, so resumed answers replay against the same baseline. */
export async function getRunHyperdrive({
  learner,
  lessonId,
  run,
  steps,
  studySessionId,
}: {
  learner: LearnerScope;
  lessonId: string;
  run: { startedAt: Date };
  steps: readonly LessonQuestionRow[];
  studySessionId: string | null;
}): Promise<LibraryLessonRun["hyperdrive"]> {
  const { userId } = learner;
  const since = await findFirstOpening({ ...learner, lessonId });

  const [knownStepIds, sessionAnswers] = await Promise.all([
    getKnownStepIds({ before: run.startedAt, since, steps, userId }),
    loadStudySessionAnswers({ studySessionId, userId }),
  ]);

  const earlier = sessionAnswers.filter((answer) => answer.answeredAt < run.startedAt);

  return { knownStepIds, streak: scoreAnswers({ answers: earlier }).streak };
}
