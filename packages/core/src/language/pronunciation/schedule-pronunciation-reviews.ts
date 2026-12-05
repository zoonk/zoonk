import "server-only";
import { prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { trimPunctuation } from "@zoonk/utils/string";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { isInStoredScript, toStoredRomanization } from "../../library/language/_utils/romanization";
import { normalizeWordKey } from "../../player/contracts/build-word-bank-options";
import { schedulePronunciationMiss } from "./pronunciation-rules";
import { toSentencePieces } from "./sentence-pieces";

type ReviewWord = { audioUrl: string | null; id: string; word: string };

function findWords({
  targetLanguage,
  texts,
}: {
  targetLanguage: string;
  texts: readonly string[];
}) {
  return prisma.word.findMany({
    orderBy: { createdAt: "asc" },
    select: { audioUrl: true, id: true, word: true },
    where: {
      OR: texts.map((text) => ({ word: { equals: text, mode: "insensitive" as const } })),
      targetLanguage,
    },
  });
}

function pickWord({
  language,
  rows,
  text,
}: {
  language: string;
  rows: readonly ReviewWord[];
  text: string;
}) {
  const key = normalizeWordKey({ language, word: text });
  const copies = rows.filter((row) => normalizeWordKey({ language, word: row.word }) === key);
  return copies.find((row) => row.audioUrl) ?? copies[0] ?? null;
}

async function findOrCreateWords({
  targetLanguage,
  texts,
}: {
  targetLanguage: string;
  texts: readonly string[];
}): Promise<{ orgSlug: string | null; words: ReviewWord[] }> {
  const existing = await findWords({ targetLanguage, texts });

  const missing = texts.filter(
    (text) =>
      isInStoredScript({ language: targetLanguage, text }) &&
      !pickWord({ language: targetLanguage, rows: existing, text }),
  );

  const organization = await prisma.organization.findUnique({ where: { slug: AI_ORG_SLUG } });

  if (missing.length > 0 && organization) {
    await prisma.word.createMany({
      data: missing.map((word) => ({
        organizationId: organization.id,
        romanization: toStoredRomanization({
          language: targetLanguage,
          romanization: null,
          text: word,
        }),
        targetLanguage,
        word,
      })),
      skipDuplicates: true,
    });
  }

  const rows = missing.length > 0 ? await findWords({ targetLanguage, texts }) : existing;
  const picked = texts.flatMap((text) => pickWord({ language: targetLanguage, rows, text }) ?? []);
  const words = [...new Map(picked.map((word) => [word.id, word])).values()];

  return { orgSlug: organization?.slug ?? null, words };
}

type ReviewSentence = { id: string; sentence: string; targetLanguage: string };

function holdsWord({
  language,
  sentence,
  word,
}: {
  language: string;
  sentence: ReviewSentence | null | undefined;
  word: string;
}): boolean {
  return Boolean(
    sentence?.targetLanguage === language &&
    toSentencePieces({ language, sentence: sentence.sentence, word }),
  );
}

/**
 * A shared sentence with the text the learner was asked to say. It's found by its text, not by the
 * step, so a mistake replayed after its step was deleted still finds it.
 */
function findMissedSentence({ language, text }: { language: string; text: string | null }) {
  return text
    ? prisma.sentence.findFirst({
        orderBy: [{ audioUrl: { nulls: "last", sort: "asc" } }, { id: "asc" }],
        select: { id: true, sentence: true, targetLanguage: true },
        where: { sentence: text, targetLanguage: language },
      })
    : null;
}

/**
 * Internal grader bridge: the caller must already have authorized the session and answer. Each
 * word is practiced inside the sentence it was missed in, so a word with no sentence that holds it
 * gets no new review. A review keeps its sentence while that still holds the word, so a round
 * that's open never changes under the learner.
 */
export async function schedulePronunciationReviews({
  missedIn: missedText,
  targetLanguage,
  timeZone,
  userId,
  userLanguage,
  words,
}: {
  missedIn: string | null;
  targetLanguage: string;
  timeZone: string;
  userId: string;
  userLanguage: string;
  words: readonly string[];
}): Promise<string[]> {
  const texts = [...new Set(words.map((word) => trimPunctuation(word)).filter(Boolean))];

  if (texts.length === 0) {
    return [];
  }

  const [{ orgSlug, words: rows }, missedIn] = await Promise.all([
    findOrCreateWords({ targetLanguage, texts }),
    findMissedSentence({ language: targetLanguage, text: missedText }),
  ]);

  const schedule = schedulePronunciationMiss({ now: new Date(), timeZone });

  const reviews = await writeLearnerChange({ userId }, async (tx) => {
    const existing = await tx.pronunciationReview.findMany({
      include: { sentence: { select: { id: true, sentence: true, targetLanguage: true } } },
      where: { userId, wordId: { in: rows.map((row) => row.id) } },
    });

    const planned = rows.flatMap((row) => {
      const review = existing.find((item) => item.wordId === row.id);
      const current = review?.sentenceId ?? null;

      const keeps = holdsWord({
        language: targetLanguage,
        sentence: review?.sentence,
        word: row.word,
      });

      const fresh = holdsWord({ language: targetLanguage, sentence: missedIn, word: row.word });

      const nextSentenceId = !keeps && fresh && missedIn ? missedIn.id : current;

      return review || nextSentenceId ? [{ nextSentenceId, review, row }] : [];
    });

    const same = planned.every(
      ({ nextSentenceId, review }) =>
        review &&
        review.stage === schedule.stage &&
        review.dueAt?.getTime() === schedule.dueAt?.getTime() &&
        review.userLanguage === userLanguage &&
        review.sentenceId === nextSentenceId,
    );

    if (same) {
      return unchanged(planned.flatMap(({ review }) => (review ? [review] : [])));
    }

    return Promise.all(
      planned.map(({ nextSentenceId, row }) =>
        tx.pronunciationReview.upsert({
          create: {
            ...schedule,
            language: targetLanguage,
            sentenceId: nextSentenceId,
            userId,
            userLanguage,
            wordId: row.id,
          },
          update: { ...schedule, sentenceId: nextSentenceId, userLanguage },
          where: { userWord: { userId, wordId: row.id } },
        }),
      ),
    );
  });

  revalidateCacheTags([getLearnerModelCacheTag(userId)]);

  if (orgSlug) {
    await oweFollowUps({
      followUps: rows
        .filter(
          (row) =>
            !row.audioUrl &&
            reviews.some((review) => review.wordId === row.id && review.sentenceId !== null),
        )
        .map((row) => ({ input: { orgSlug, targetLanguage, wordId: row.id }, kind: "voiceWord" })),
      userId,
    });
  }

  return reviews.map((review) => review.id);
}
