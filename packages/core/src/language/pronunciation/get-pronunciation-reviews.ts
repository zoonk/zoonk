import "server-only";
import { prisma } from "@zoonk/db";
import { resolveViewGoal } from "../../view-models/_utils/resolve-view-goal";
import { type PronunciationReviewsView } from "./pronunciation-contract";
import { MAX_PRONUNCIATION_ROUND_SENTENCES } from "./pronunciation-rules";
import { toSentencePieces } from "./sentence-pieces";

export type PronunciationReviewsResult =
  | { reviews: PronunciationReviewsView; status: "ready" }
  | { status: "noGoal" | "notFound" | "notLanguage" | "unauthorized" };

/**
 * Due reviews the learner can say inside their sentence, for the round and Today alike. A review
 * whose sentence is gone, or no longer holds the word after a content fix, waits for the word's
 * next miss.
 */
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
  const rows = await prisma.pronunciationReview.findMany({
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      sentence: { select: { audioUrl: true, romanization: true, sentence: true } },
      userLanguage: true,
      word: { select: { id: true, word: true } },
    },
    where: { dueAt: { lte: now }, language, sentenceId: { not: null }, userId },
  });

  const due = rows.flatMap(({ sentence, ...row }) => {
    const pieces =
      sentence && toSentencePieces({ language, sentence: sentence.sentence, word: row.word.word });

    return sentence && pieces ? [{ ...row, pieces, sentence }] : [];
  });

  return due.slice(0, take);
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

  const rows = await findDuePronunciationReviews({
    language: goal.targetLanguage,
    now: new Date(),
    take: MAX_PRONUNCIATION_ROUND_SENTENCES,
    userId,
  });

  const guides = await prisma.wordPronunciation.findMany({
    select: { pronunciation: true, tip: true, userLanguage: true, wordId: true },
    where: { OR: rows.map((row) => ({ userLanguage: row.userLanguage, wordId: row.word.id })) },
  });

  return {
    reviews: {
      goalId: goal.id,
      language: goal.targetLanguage,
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
}
