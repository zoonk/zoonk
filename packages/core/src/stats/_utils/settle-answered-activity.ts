import { type TransactionClient } from "@zoonk/db";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { type JsonObject } from "@zoonk/utils/json";
import { getAnswersEnergyDelta } from "../../sessions/brain-power";
import { type ProgressLock, creditActivity } from "../credit-activity";

/** Questions left open while the learner was away do not count the whole absence as study. */
const MAX_QUESTION_MINUTES = 5;

export function getAnswerTimeMs(
  answers: readonly { durationMs: number }[],
  maxMs = MAX_QUESTION_MINUTES * MS_PER_MINUTE,
) {
  return answers.reduce((total, answer) => total + Math.min(answer.durationMs, maxMs), 0);
}

export type AnsweredActivity = {
  /** `isCorrect` is null for a question taken out of its test after it was answered: it counts as neither right nor wrong. */
  answers: readonly { durationMs: number; isCorrect: boolean | null }[];
  contentIds: JsonObject;
  goalId: string;
  lessonKind: "focusTest" | "levelTest" | "testOut";
  timeZone: string;
  userId: string;
};

/** Requires the owner's progress lock and the caller's settlement transaction. */
export async function settleAnsweredActivity(
  transaction: TransactionClient,
  {
    answers,
    contentIds,
    goalId,
    lessonKind,
    lock,
    timeZone,
    userId,
  }: AnsweredActivity & { lock: ProgressLock },
) {
  const correct = answers.filter((answer) => answer.isCorrect === true).length;
  const incorrect = answers.filter((answer) => answer.isCorrect === false).length;

  const seconds = Math.round(getAnswerTimeMs(answers) / MS_PER_SECOND);

  const energyDelta = getAnswersEnergyDelta({ correct, incorrect });

  const { events, progress } = await creditActivity(transaction, {
    lock,
    rows: [
      {
        brainPower: 0,
        contentIds,
        correctAnswers: correct,
        energyDelta,
        goalId,
        incorrectAnswers: incorrect,
        kind: "questions",
        lessonKind,
        seconds,
        startedAt: new Date(lock.completedAt.getTime() - seconds * MS_PER_SECOND),
        titleSnapshot: null,
      },
    ],
    timeZone,
    userId,
  });

  return { event: events[0], progress };
}
