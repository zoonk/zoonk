import { type Attempt, type TransactionClient, queryRows, sql } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { type WordBoard } from "../block-payload";
import { type QuestionAnswer } from "../contract";
import { type MatchItem } from "./match-items";

const MONTH = 30;
const FOUR_MONTHS = 120;
const INTERVAL_DAYS = [1, 3, DAYS_PER_WEEK, 2 * DAYS_PER_WEEK, MONTH, 2 * MONTH, FOUR_MONTHS];

/** Tells clients a question holds the learner's own words and has no bank item. */
export const OWN_WORDS_KEY = "wordMeanings";

export function wordBoardItem(board: WordBoard): MatchItem & { set: null } {
  return {
    content: {
      pairs: board.pairs.map(({ left, right }) => ({ left, right })),
      question: board.question,
      reason: "",
    },
    format: "matchPairs",
    id: board.id,
    language: board.language,
    set: null,
    skillId: board.skillId,
  };
}

export function isWordBoardAnswer(board: WordBoard, answer: QuestionAnswer) {
  if ("dontKnow" in answer) {
    return true;
  }

  const count = board.pairs.length;

  return (
    "matches" in answer &&
    answer.matches.length === count &&
    new Set(answer.matches).size === count &&
    answer.matches.every((index) => index < count) &&
    (answer.misses ?? []).every(({ left, right }) => left < count && right < count)
  );
}

export async function scheduleMeanings({
  answer,
  attempt,
  board,
  correctAnswer,
  tx,
}: {
  answer: QuestionAnswer;
  attempt: Attempt;
  board: WordBoard;
  correctAnswer: QuestionAnswer;
  tx: TransactionClient;
}) {
  if (!("matches" in correctAnswer)) {
    throw new Error("A word board must have a match key");
  }

  const choices = "matches" in answer ? answer.matches : [];
  const misses = "matches" in answer ? (answer.misses ?? []) : [];
  const missed = new Set(misses.map(({ left }) => left));

  // A vocabulary merge moves the schedule under the word lock. Never recreate a retired id.
  const active = await queryRows(
    sql`
    SELECT id FROM words WHERE id = ANY(${board.pairs.map((pair) => pair.wordId)}::uuid[])
    ORDER BY id FOR KEY SHARE
  `,
    { id: "pg/text@1" },
    tx,
  );

  await Promise.all(
    board.pairs.map(async (pair, index) => {
      const clean = choices[index] === correctAnswer.matches[index] && !missed.has(index);

      if ((clean && !pair.due) || !active.some(({ id }) => id === pair.wordId)) {
        return null;
      }

      const stage = clean ? Math.min(pair.stage + 1, INTERVAL_DAYS.length - 1) : 0;
      const days = INTERVAL_DAYS[stage] ?? 1;

      const identity = {
        meaning: pair.meaning,
        userId: attempt.userId,
        userLanguage: board.language,
        wordId: pair.wordId,
      };

      const data = {
        dueOn: new Date(attempt.localDate.getTime() + days * MS_PER_DAY),
        lastReviewedAt: attempt.answeredAt,
        stage,
      };

      // Two goals can freeze the same due word. Only the first answer moves that schedule.
      return pair.reviewedAt
        ? tx.orm.public.WordMeaningReview.where({
            ...identity,
            lastReviewedAt: new Date(pair.reviewedAt),
          }).updateAndCount(data)
        : tx.orm.public.WordMeaningReview.createAndCount([{ ...identity, ...data }], {
            onConflict: "skip",
          });
    }),
  );
}
