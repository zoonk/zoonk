import "server-only";
import {
  type LearningEvent,
  type TransactionClient,
  asc,
  db,
  desc,
  eq,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { findSavedAttempt, getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { lessonStepAnswerSchema } from "../contract";
import { playedTurns } from "../lesson-run";
import { loadProgressRuns, lockOpenRun } from "./lesson-runs";
import { type PracticeAnswer, practiceAnswers } from "./practice-answers";
import { readDeferredStepIds } from "./unchecked-answers";

/** Misses on the first answer, a self-correction and the end-of-lesson retry; a right answer after them still counts. */
const MAX_MISSES_PER_STEP_IN_PROGRESS_WINDOW = 3;

/** Leave out `isCorrect` before grading: only a right answer closes the screen then. */
export async function findClosingAnswer({
  attemptId,
  client = db,
  isAnsweredOnce = false,
  isCorrect,
  lessonId,
  organizationId,
  stepId,
  until,
  userId,
}: {
  attemptId?: string;
  client?: TransactionClient;
  /** Its first answer closes it, right or wrong. */
  isAnsweredOnce?: boolean;
  isCorrect?: boolean;
  lessonId: string;
  organizationId?: string;
  stepId: string;
  until: Date;
  userId: string;
}): Promise<string | null> {
  const runs = await loadProgressRuns({ client, lessonId, organizationId, until, userId });
  const completion = practiceAnswers(runs).find((item) => !item.retryOf && item.stepId === stepId);

  if (completion) {
    return completion.id;
  }

  const since = runs[0]?.startedAt ?? until;
  const most = isAnsweredOnce ? 1 : MAX_MISSES_PER_STEP_IN_PROGRESS_WINDOW;

  const answers = await client.query.attempts.findMany({
    columns: { answer: true, id: true, isCorrect: true },
    limit: most,
    orderBy: (row) => [desc(row.isCorrect), desc(row.answeredAt), desc(row.id)],
    where: {
      ...NOT_MISTAKE_PRACTICE,
      answeredAt: { gte: since },
      stepId,
      userId,
      ...(attemptId && { id: { ne: attemptId } }),
    },
  });

  // A practice played through its turns is closed for an app that sends another kind of answer too.
  const closing = answers.find(
    ({ answer, isCorrect: wasRight }) =>
      wasRight || playedTurns(lessonStepAnswerSchema.safeParse(answer).data) !== null,
  );

  if (closing) {
    return closing.id;
  }

  const missedEnough = (isAnsweredOnce || isCorrect === false) && answers.length >= most;

  return missedEnough ? (answers[0]?.id ?? null) : null;
}

/** A guest's answers keep their ids once they sign up; an answer sent without a key is a new attempt. */
type RunAttempt = {
  key?: string;
  run: Pick<LearningEvent, "contentIds">;
  stepId: string;
  userId: string;
};

export function runAttemptId({ key, run, stepId, userId }: RunAttempt) {
  return getAnswerAttemptId({
    key: key ?? crypto.randomUUID(),
    questionId: stepId,
    userId: getString(run.contentIds, "guestId") ?? userId,
  });
}

export async function findRunAttempt(input: RunAttempt) {
  const { key, userId } = input;
  const attemptId = runAttemptId(input);
  return { attemptId, saved: key ? await findSavedAttempt({ attemptId, userId }) : null };
}

type AnsweredScreen = {
  lessonId: string;
  organizationId?: string;
  run: Pick<LearningEvent, "startedAt">;
  stepId: string;
  userId: string;
};

export async function finishPractice(
  client: TransactionClient,
  { lessonId, organizationId, run, stepId, userId }: AnsweredScreen,
) {
  const runs = await loadProgressRuns({
    client,
    lessonId,
    organizationId,
    until: run.startedAt,
    userId,
  });

  const ids = runs.map(({ id }) => id);

  await client.execute(sql`
    UPDATE learning_events
       SET place = (place - 'draft') || '{"view":"debrief"}'::jsonb
     WHERE id = ANY(${sql.param(ids)}::uuid[])
       AND place->>'stepId' = ${stepId}
       AND place->>'view' = 'exercise'
  `);
}

async function retryTarget(
  tx: TransactionClient,
  { lessonId, organizationId, round, run, stepId, userId }: AnsweredScreen & { round: number },
) {
  const runs = await loadProgressRuns({
    client: tx,
    lessonId,
    organizationId,
    until: run.startedAt,
    userId,
  });

  const since = runs[0]?.startedAt;

  if (!since) {
    return null;
  }

  const answers = practiceAnswers(runs).filter((item) => item.stepId === stepId);

  const attempts = await tx.query.attempts.findMany({
    columns: { id: true },
    limit: 2,
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where: { ...NOT_MISTAKE_PRACTICE, answeredAt: { gte: since }, stepId, userId },
  });

  return findOriginal(answers, attempts, round);
}

function findOriginal(answers: PracticeAnswer[], attempts: { id: string }[], round: number) {
  const original = [...attempts, ...answers.filter((item) => !item.retryOf)][round];

  if (!original) {
    return null;
  }

  return { id: original.id, previous: answers.findLast((item) => item.retryOf === original.id) };
}

async function writePracticeAnswer(
  tx: TransactionClient,
  {
    answers,
    contentIds,
    retryOf,
    run,
    submission,
  }: Pick<LearningEvent, "contentIds"> & {
    answers: readonly PracticeAnswer[];
    retryOf: string | undefined;
    run: Pick<LearningEvent, "id">;
    submission: PracticeAnswer;
  },
) {
  const ids = isJsonObject(contentIds) ? contentIds : {};
  const kept = answers.filter((item) => !retryOf || item.retryOf !== retryOf);

  foundRow(
    await tx
      .update(tables.learningEvents)
      .set({
        contentIds: {
          ...ids,
          practiceAnswers: [...kept, retryOf ? { ...submission, retryOf } : submission],
        },
      })
      .where(eq(tables.learningEvents.id, run.id))
      .returning({ id: tables.learningEvents.id }),
  );
}

export async function savePracticeAnswer({
  reopened = false,
  lessonId,
  organizationId,
  run,
  submission,
  retryRound,
  userId,
  withFirstAnswer,
}: {
  reopened?: boolean;
  retryRound?: number;
  lessonId: string;
  organizationId?: string;
  run: Pick<LearningEvent, "id" | "startedAt">;
  submission: PracticeAnswer;
  userId: string;
  /** Writes that belong with the screen's first answer, in its transaction. Another round makes none. */
  withFirstAnswer?: (tx: TransactionClient) => Promise<void>;
}) {
  const change = { planInputs: withFirstAnswer !== undefined, userId };

  const status = await writeLearnerChange(change, async (tx) => {
    if (!reopened && !(await lockOpenRun(tx, run.id))) {
      return unchanged("runEnded");
    }

    const scope = { lessonId, organizationId, stepId: submission.stepId, userId };
    let retryOf: string | undefined;

    const current = foundRow(
      await tx.query.learningEvents.findFirst({
        columns: { contentIds: true },
        where: { id: run.id },
      }),
    );

    const answers = practiceAnswers([current]);
    const previous = answers.filter((item) => item.stepId === scope.stepId);

    if (reopened && !readDeferredStepIds([current]).includes(scope.stepId)) {
      return unchanged("invalid");
    }

    // An edit after a lost response can arrive before the learner knows the original was saved.
    const round = reopened && submission.sketchDetails && previous.length > 0 ? 0 : retryRound;

    if (round !== undefined) {
      const target = reopened
        ? findOriginal(previous, [], round)
        : await retryTarget(tx, { ...scope, round, run });

      if (!target || target.id === submission.id) {
        return unchanged("invalid");
      }

      if (
        target.previous &&
        (target.previous.id === submission.id || target.previous.answeredAt > submission.answeredAt)
      ) {
        return unchanged("closed");
      }

      retryOf = target.id;
    } else if (reopened) {
      if (previous.length > 0) {
        return unchanged("invalid");
      }
    } else {
      const closing = await findClosingAnswer({
        ...scope,
        client: tx,
        isAnsweredOnce: playedTurns(submission.answer) !== null,
        until: run.startedAt,
      });

      if (closing) {
        return unchanged("closed");
      }

      await finishPractice(tx, { ...scope, run });
    }

    await writePracticeAnswer(tx, {
      answers,
      contentIds: current.contentIds,
      retryOf,
      run,
      submission,
    });

    if (!retryOf) {
      await withFirstAnswer?.(tx);
    }

    return "saved" as const;
  });

  if (status === "saved") {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return status;
}
