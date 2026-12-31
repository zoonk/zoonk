import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { generateLanguageSentenceOrders } from "@zoonk/ai/tasks/language/language-sentence-orders";
import { type TransactionClient, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { refreshSentenceMistakes } from "../../mistakes/refresh-sentence-mistakes";
import { type ArrangeBankSentence } from "../../player/contracts/arrange-bank-words";
import {
  type SentenceOrders,
  checkOrderCandidates,
  keepSentenceOrders,
  toOrderCandidates,
} from "./sentence-orders";
import { MAX_SENTENCE_ORDERS_ATTEMPTS } from "./sentence-orders-constants";

type Analytics = Parameters<typeof generateLanguageSentenceOrders>[0]["analytics"];

const OWED_LESSONS_PER_SWEEP = 1000;

export type OwedSentenceOrdersStatus = "changed" | "skipped" | "written";

type OwedSentence = ArrangeBankSentence & { sentenceId: string };

type SentenceOrderLanguages = { learnerLanguage: string; targetLanguage: string };

export type SentenceOrderCandidates = {
  candidates: SentenceOrders[];
  learnerLanguage: string;
  sentences: OwedSentence[];
  targetLanguage: string;
};

export type SentenceOrderCandidatesResult =
  | { candidates: SentenceOrderCandidates; status: "generated" }
  | { status: "skipped" };

class SentencesChangedError extends Error {
  override name = "SentencesChangedError";
}

/** The sentences learners arrange: a text they only read (a choice screen's) has no other order. */
async function readSentences(client: TransactionClient, lessonId: string): Promise<OwedSentence[]> {
  const rows = await client.query.lessonSentences.findMany({
    columns: {
      distractors: true,
      sentenceId: true,
      translation: true,
      translationDistractors: true,
    },
    orderBy: { position: "asc" },
    where: { lessonId, sentence: { NOT: { librarySteps: { kind: "multipleChoice", lessonId } } } },
    with: { sentence: { columns: { sentence: true } } },
  });

  return rows.map((row) => ({ ...row, sentence: row.sentence.sentence }));
}

function toSentencesKey(sentences: readonly OwedSentence[]): string {
  return JSON.stringify(
    sentences.map((item) => [
      item.sentenceId,
      item.sentence,
      item.translation,
      item.distractors,
      item.translationDistractors,
    ]),
  );
}

/**
 * Raw, so claiming an attempt leaves `updatedAt` alone: it tells clients the lesson changed, and
 * nothing a learner sees has yet.
 */
async function claimAttempt(lessonId: string): Promise<boolean> {
  const { rowCount } = await db.execute<never>(sql`
    UPDATE library_lessons
    SET sentence_orders_attempts = sentence_orders_attempts + 1
    WHERE id = ${lessonId}::uuid
      AND target_language IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM lesson_sentences
        WHERE lesson_id = library_lessons.id AND orders_owed_at IS NOT NULL
      )
      AND sentence_orders_attempts < ${MAX_SENTENCE_ORDERS_ATTEMPTS}
  `);

  return Boolean(rowCount);
}

async function readOwedLesson(lessonId: string) {
  const [lesson, sentences] = await Promise.all([
    db.query.lessons.findFirst({
      columns: { language: true, targetLanguage: true },
      where: { id: lessonId },
    }),
    readSentences(db, lessonId),
  ]);

  return lesson?.targetLanguage
    ? { learnerLanguage: lesson.language, sentences, targetLanguage: lesson.targetLanguage }
    : null;
}

/**
 * The new answers and those the lesson already accepted that its bank can still build: a run can
 * miss a right answer an earlier one found. A rewrite that must drop old answers clears them first.
 */
function mergeAnswers({
  languages,
  orders,
  saved,
  sentence,
}: {
  languages: SentenceOrderLanguages;
  orders: SentenceOrders | undefined;
  saved: { otherSentenceOrders: string[]; otherTranslationOrders: string[] } | undefined;
  sentence: OwedSentence;
}) {
  const merged = keepSentenceOrders({
    languages,
    sentence: {
      ...sentence,
      otherOrders: [...(orders?.otherOrders ?? []), ...(saved?.otherSentenceOrders ?? [])],
      otherTranslationOrders: [
        ...(orders?.otherTranslationOrders ?? []),
        ...(saved?.otherTranslationOrders ?? []),
      ],
    },
  });

  return {
    otherSentenceOrders: merged.otherOrders,
    otherTranslationOrders: merged.otherTranslationOrders,
  };
}

async function writeOrders({
  languages,
  lessonId,
  orders,
  sentences,
}: {
  languages: SentenceOrderLanguages;
  lessonId: string;
  orders: SentenceOrders[];
  sentences: readonly OwedSentence[];
}): Promise<boolean> {
  const { error } = await safeAsync(() =>
    db.transaction(async (tx) => {
      await tx
        .update(tables.lessons)
        .set({ updatedAt: new Date() })
        .where(eq(tables.lessons.id, lessonId));

      const cleared = await tx
        .update(tables.lessonSentences)
        .set({ ordersOwedAt: null })
        .where(matching.lessonSentences({ lessonId, ordersOwedAt: { isNotNull: true } }));

      if (
        !cleared.rowCount ||
        toSentencesKey(await readSentences(tx, lessonId)) !== toSentencesKey(sentences)
      ) {
        throw new SentencesChangedError();
      }

      const saved = await tx.query.lessonSentences.findMany({
        columns: { otherSentenceOrders: true, otherTranslationOrders: true, sentenceId: true },
        where: { lessonId },
      });

      const written = sentences.map((sentence, index) => ({
        ...sentence,
        ...mergeAnswers({
          languages,
          orders: orders[index],
          saved: saved.find((row) => row.sentenceId === sentence.sentenceId),
          sentence,
        }),
      }));

      await Promise.all(
        written.map((item) =>
          tx
            .update(tables.lessonSentences)
            .set({
              otherSentenceOrders: item.otherSentenceOrders,
              otherTranslationOrders: item.otherTranslationOrders,
            })
            .where(matching.lessonSentences({ lessonId, sentenceId: item.sentenceId }))
            .returning({ lessonId: tables.lessonSentences.lessonId })
            .then(foundRow),
        ),
      );

      await refreshSentenceMistakes(tx, { lessonId, sentences: written });
    }),
  );

  if (error instanceof SentencesChangedError) {
    return false;
  }

  if (error) {
    throw error;
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  return true;
}

/**
 * Internal workflow bridge, the first of a lesson's two orders steps: candidate orders a learner can
 * build from its tiles, for `writeCheckedSentenceOrders` to review. The caller holds the lesson's run
 * token.
 */
export async function generateSentenceOrderCandidates({
  analytics,
  lessonId,
  serviceTier,
}: {
  analytics?: Analytics;
  lessonId: string;
  serviceTier?: ServiceTier;
}): Promise<SentenceOrderCandidatesResult> {
  if (!(await claimAttempt(lessonId))) {
    return { status: "skipped" };
  }

  const lesson = await readOwedLesson(lessonId);

  if (!lesson) {
    return { status: "skipped" };
  }

  const { data } = await generateLanguageSentenceOrders({
    analytics: { contentScope: "shared", ...analytics },
    learnerLanguage: lesson.learnerLanguage,
    sentences: lesson.sentences,
    serviceTier,
    targetLanguage: lesson.targetLanguage,
  });

  const candidates = toOrderCandidates({
    generated: data,
    languages: lesson,
    sentences: lesson.sentences,
  });

  return { candidates: { ...lesson, candidates }, status: "generated" };
}

/**
 * Internal workflow bridge, the second step: saves the candidates a native teacher accepts. The
 * caller holds the lesson's run token. A lesson rewritten meanwhile keeps what its new write wrote
 * and still owes its orders.
 */
export async function writeCheckedSentenceOrders({
  analytics,
  candidates,
  lessonId,
  serviceTier,
}: {
  analytics?: Analytics;
  candidates: SentenceOrderCandidates;
  lessonId: string;
  serviceTier?: ServiceTier;
}): Promise<OwedSentenceOrdersStatus> {
  if (!(await claimAttempt(lessonId))) {
    return "skipped";
  }

  const orders = await checkOrderCandidates({
    ...candidates,
    analytics: { contentScope: "shared", ...analytics },
    serviceTier,
  });

  return (await writeOrders({
    languages: candidates,
    lessonId,
    orders,
    sentences: candidates.sentences,
  }))
    ? "written"
    : "changed";
}

/** Internal bridge for the daily sweep. */
export async function listOwedSentenceOrders(): Promise<string[]> {
  const { rows: lessons } = await db.execute<{ id: string }>(sql`
    SELECT lesson.id
    FROM library_lessons lesson
    JOIN lesson_sentences sentence ON sentence.lesson_id = lesson.id
    WHERE sentence.orders_owed_at IS NOT NULL
      AND lesson.target_language IS NOT NULL
      AND lesson.sentence_orders_attempts < ${MAX_SENTENCE_ORDERS_ATTEMPTS}
    GROUP BY lesson.id
    ORDER BY (
      SELECT MAX(COALESCE(activity.ended_at, activity.started_at))
      FROM learning_events activity
      WHERE activity.kind = 'lesson'
        AND activity.content_ids @> jsonb_build_object('lessonId', lesson.id::text)
    ) DESC NULLS LAST, MIN(sentence.orders_owed_at) ASC, lesson.id ASC
    LIMIT ${OWED_LESSONS_PER_SWEEP}
  `);

  return lessons.map((lesson) => lesson.id);
}
