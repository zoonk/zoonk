import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { trimPunctuation } from "@zoonk/utils/string";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findPracticeWords } from "../../library/language/_utils/practice-words";
import { isInStoredScript, toStoredRomanization } from "../../library/language/_utils/romanization";
import { schedulePronunciationMiss } from "./pronunciation-rules";
import { toSentencePieces } from "./sentence-pieces";

type ReviewWord = { audioUrl: string | null; id: string; word: string };

async function findOrCreateWords({
  lessonId,
  targetLanguage,
  texts,
}: {
  lessonId?: string;
  targetLanguage: string;
  texts: readonly string[];
}): Promise<{ orgSlug: string | null; words: ReviewWord[] }> {
  const existing = await findPracticeWords({ lessonId, targetLanguage, texts });

  const missing = texts.filter(
    (text) => isInStoredScript({ language: targetLanguage, text }) && !existing(text),
  );

  const organization = await prisma.orm.public.Organization.where({ slug: AI_ORG_SLUG }).first();

  if (missing.length > 0 && organization) {
    await prisma.orm.public.Word.createAndCount(
      missing.map((word) => ({
        organizationId: organization.id,
        readingKey: "",
        romanization: toStoredRomanization({
          language: targetLanguage,
          romanization: null,
          text: word,
        }),
        targetLanguage,
        word,
      })),
      { onConflict: "skip" },
    );
  }

  const rows =
    missing.length > 0 ? await findPracticeWords({ lessonId, targetLanguage, texts }) : existing;

  const picked = texts.flatMap((text) => rows(text) ?? []);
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
    ? prisma.orm.public.Sentence.where({ sentence: text, targetLanguage: language })
        .orderBy([(row) => row.audioUrl.asc({ nulls: "last" }), (row) => row.id.asc()])
        .select("id", "sentence", "targetLanguage")
        .first()
    : null;
}

export type PronunciationReviewWords = {
  missedIn: ReviewSentence | null;
  orgSlug: string | null;
  rows: ReviewWord[];
  targetLanguage: string;
};

/**
 * The shared words a miss practices, found or added, and the sentence it was missed in, read
 * before the write that counts the miss. Null when the miss leaves no word to practice.
 */
export async function findPronunciationReviewWords({
  lessonId,
  missedIn: missedText,
  targetLanguage,
  words,
}: {
  lessonId?: string;
  missedIn: string | null;
  targetLanguage: string;
  words: readonly string[];
}): Promise<PronunciationReviewWords | null> {
  const texts = [...new Set(words.map((word) => trimPunctuation(word)).filter(Boolean))];

  if (texts.length === 0) {
    return null;
  }

  const [{ orgSlug, words: rows }, missedIn] = await Promise.all([
    findOrCreateWords({ lessonId, targetLanguage, texts }),
    findMissedSentence({ language: targetLanguage, text: missedText }),
  ]);

  return { missedIn, orgSlug, rows, targetLanguage };
}

/**
 * Internal grader bridge, called in the transaction that counts the miss, so a counted miss never
 * loses its reviews: the caller must already have authorized the session and answer. Each word is
 * practiced inside the sentence it was missed in, so a word with no sentence that holds it gets no
 * new review. A review keeps its sentence while that still holds the word, so a round that's open
 * never changes under the learner.
 */
export async function schedulePronunciationReviews(
  tx: TransactionClient,
  {
    found: { missedIn, orgSlug, rows, targetLanguage },
    now,
    timeZone,
    userId,
    userLanguage,
  }: {
    found: PronunciationReviewWords;
    /** When the word was missed: a held take counts at the time it was said. */
    now: Date;
    timeZone: string;
    userId: string;
    userLanguage: string;
  },
): Promise<string[]> {
  const schedule = schedulePronunciationMiss({ now, timeZone });

  const existing = await tx.orm.public.PronunciationReview.where((row) =>
    and(row.userId.eq(userId), row.wordId.in(rows.map(({ id }) => id))),
  )
    .include("sentence", (sentence) => sentence.select("id", "sentence", "targetLanguage"))
    .all();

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

    return review || nextSentenceId ? [{ nextSentenceId, row }] : [];
  });

  const reviews = await Promise.all(
    planned.map(({ nextSentenceId, row }) =>
      tx.orm.public.PronunciationReview.upsert({
        conflictOn: ["userId", "wordId"],
        create: {
          ...schedule,
          language: targetLanguage,
          sentenceId: nextSentenceId,
          userId,
          userLanguage,
          wordId: row.id,
        },
        update: { ...schedule, sentenceId: nextSentenceId, userLanguage },
      }),
    ),
  );

  if (orgSlug) {
    await oweFollowUps({
      db: tx,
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
