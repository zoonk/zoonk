import { type TeamsOwnAnswer } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isMarked, readSavedAnswer } from "./own-answers";

/** A few minutes a day at most, whatever they missed. */
export const MOST_RETURNS_A_DAY = 4;

type Answer = Pick<TeamsOwnAnswer, "answer" | "createdAt" | "isReturn" | "partId" | "stepId">;

export type MissedQuestion = { partId: string; stepId: string };

/**
 * What they got wrong the first time and haven't got right on a later day, the oldest first. A question waits
 * for the day after its last answer, so it never comes back while they still remember the screen.
 */
export function findMissed(
  answers: readonly Answer[],
  { now, timeZone }: { now: Date; timeZone: string },
): { answeredToday: number; due: MissedQuestion[]; laterToo: boolean } {
  const today = getDateInTimeZone({ date: now, timeZone });
  const byScreen = Map.groupBy(answers, ({ partId, stepId }) => `${partId}:${stepId}`);

  const missed = [...byScreen.values()].flatMap((rows) => {
    const marked = rows
      .map((row) => ({ ...row, ...readSavedAnswer(row) }))
      .filter((row) => isMarked(row))
      .toSorted((a, b) => Number(a.createdAt) - Number(b.createdAt));

    const [first] = marked;
    const last = marked.at(-1);
    const isLearned = marked.some(({ isReturn, verdict }) => isReturn && verdict === "right");

    return first?.verdict === "wrong" && last && !isLearned
      ? [{ day: getDateInTimeZone({ date: last.createdAt, timeZone }), first, last }]
      : [];
  });

  const due = missed
    .filter(({ day }) => day < today)
    .toSorted((a, b) => Number(a.last.createdAt) - Number(b.last.createdAt));

  const answeredToday = new Set(
    answers
      .filter(
        ({ createdAt, isReturn }) =>
          isReturn && getDateInTimeZone({ date: createdAt, timeZone }) >= today,
      )
      .map(({ stepId }) => stepId),
  ).size;

  return {
    answeredToday,
    due: due
      .slice(0, Math.max(0, MOST_RETURNS_A_DAY - answeredToday))
      .map(({ first: { partId, stepId } }) => ({ partId, stepId })),
    laterToo: missed.length > 0,
  };
}
