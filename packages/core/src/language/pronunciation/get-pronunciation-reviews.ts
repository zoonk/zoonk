import "server-only";
import { asc, db } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { resolveViewGoal } from "../../view-models/_utils/resolve-view-goal";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { type PronunciationReviewsView } from "./pronunciation-contract";
import { MAX_PRONUNCIATION_ROUND_SENTENCES } from "./pronunciation-rules";
import { toSentencePieces } from "./sentence-pieces";

export type PronunciationReviewsResult =
  | { reviews: PronunciationReviewsView; status: "ready" }
  | { status: "noGoal" | "notFound" | "notLanguage" | "unauthorized" };

/**
 * Reviews the learner can say inside their sentence, due in the window `dueAt` names. A review
 * whose sentence is gone, or no longer holds the word after a content fix, waits for the word's
 * next miss, so neither the round nor the day it comes back counts it.
 */
async function findSayableReviews({
  dueAt,
  language,
  userId,
}: {
  dueAt: { gt: Date } | { lte: Date };
  language: string;
  userId: string;
}) {
  const rows = await db.query.pronunciationReviews.findMany({
    columns: { dueAt: true, id: true, userLanguage: true },
    orderBy: (row) => [asc(row.dueAt), asc(row.id)],
    where: { dueAt, language, sentenceId: { isNotNull: true }, userId },
    with: {
      sentence: { columns: { audioUrl: true, romanization: true, sentence: true } },
      word: { columns: { id: true, word: true } },
    },
  });

  return rows.flatMap(({ sentence, ...row }) => {
    const pieces =
      sentence && toSentencePieces({ language, sentence: sentence.sentence, word: row.word.word });

    return sentence && pieces ? [{ ...row, pieces, sentence }] : [];
  });
}

/** Due reviews the learner can say inside their sentence, for the round and Today alike. */
export async function findDuePronunciationReviews({
  language,
  now,
  take,
  userId,
}: {
  language: string;
  now: Date;
  take?: number;
  userId: string;
}) {
  const due = await findSayableReviews({ dueAt: { lte: now }, language, userId });
  return due.slice(0, take);
}

/** The learner's next local day with sentences they can say due after now, and how many fall on it. */
async function findNextPronunciationDay({
  language,
  now,
  timeZone,
  userId,
}: {
  language: string;
  now: Date;
  timeZone: string;
  userId: string;
}): Promise<PronunciationReviewsView["nextDay"]> {
  const ahead = await findSayableReviews({ dueAt: { gt: now }, language, userId });
  const next = ahead[0]?.dueAt;

  if (!next) {
    return null;
  }

  const localDate = getDateInTimeZone({ date: next, timeZone });

  const end = getStartOfLocalDay({
    localDate: new Date(localDate.getTime() + MS_PER_DAY),
    timeZone,
  });

  const count = ahead.filter((review) => review.dueAt && review.dueAt < end).length;

  return { count, day: toIsoDay(localDate) };
}

export async function getPronunciationReviews(
  input: { goalId?: string } = {},
): Promise<PronunciationReviewsResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const { userId } = goal;

  if (goal.kind !== "language" || !goal.targetLanguage) {
    return { status: "notLanguage" };
  }

  const now = new Date();

  const rows = await findDuePronunciationReviews({
    language: goal.targetLanguage,
    now,
    take: MAX_PRONUNCIATION_ROUND_SENTENCES,
    userId,
  });

  const [guides, nextDay] = await Promise.all([
    rows.length > 0
      ? db.query.wordPronunciations.findMany({
          columns: { pronunciation: true, tip: true, userLanguage: true, wordId: true },
          where: {
            OR: rows.map((row) => ({ userLanguage: row.userLanguage, wordId: row.word.id })),
          },
        })
      : [],
    rows.length > 0
      ? null
      : findNextPronunciationDay({
          language: goal.targetLanguage,
          now,
          timeZone: getAnswerTimeZone({ goal }),
          userId,
        }),
  ]);

  const result: PronunciationReviewsResult = {
    reviews: {
      goalId: goal.id,
      language: goal.targetLanguage,
      nextDay,
      sentences: rows.map((row) => {
        const guide = guides.find(
          (item) => item.wordId === row.word.id && item.userLanguage === row.userLanguage,
        );

        return {
          audioUrl: row.sentence.audioUrl,
          id: row.id,
          pieces: row.pieces,
          respelling: guide?.pronunciation ?? null,
          romanization: row.sentence.romanization,
          tip: guide?.tip ?? null,
          word: row.word.word,
        };
      }),
    },
    status: "ready",
  };

  return inLearnerScript(result, { language: goal.targetLanguage, userId });
}
