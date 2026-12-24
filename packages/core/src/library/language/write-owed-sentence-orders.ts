import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { generateLanguageSentenceOrders } from "@zoonk/ai/tasks/language/language-sentence-orders";
import {
  type TransactionClient,
  and,
  executeSql,
  found,
  listOf,
  prisma,
  queryRows,
  related,
  sql,
} from "@zoonk/db";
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

type StoredOrders = Parameters<typeof listOf<string>>[0];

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

async function readSentences(client: TransactionClient, lessonId: string): Promise<OwedSentence[]> {
  const rows = await client.orm.public.LessonSentence.where({ lessonId })
    .orderBy((row) => row.position.asc())
    .select("distractors", "sentenceId", "translation", "translationDistractors")
    .include("sentence", (sentence) => sentence.select("sentence"))
    .all();

  return rows.map((row) => ({
    ...row,
    distractors: listOf(row.distractors),
    sentence: related(row.sentence).sentence,
    translationDistractors: listOf(row.translationDistractors),
  }));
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
  const claimed = await executeSql(sql`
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

  return claimed > 0;
}

async function readOwedLesson(lessonId: string) {
  const [lesson, sentences] = await Promise.all([
    prisma.orm.public.Lesson.where({ id: lessonId }).select("language", "targetLanguage").first(),
    readSentences(prisma, lessonId),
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
  saved: Record<"otherSentenceOrders" | "otherTranslationOrders", StoredOrders> | undefined;
  sentence: OwedSentence;
}) {
  const merged = keepSentenceOrders({
    languages,
    sentence: {
      ...sentence,
      otherOrders: [...(orders?.otherOrders ?? []), ...listOf(saved?.otherSentenceOrders ?? null)],
      otherTranslationOrders: [
        ...(orders?.otherTranslationOrders ?? []),
        ...listOf(saved?.otherTranslationOrders ?? null),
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
    prisma.transaction(async (tx) => {
      await tx.orm.public.Lesson.where({ id: lessonId }).updateAndCount({ updatedAt: new Date() });

      const cleared = await tx.orm.public.LessonSentence.where((row) =>
        and(row.lessonId.eq(lessonId), row.ordersOwedAt.isNotNull()),
      ).updateAndCount({ ordersOwedAt: null });

      if (
        cleared === 0 ||
        toSentencesKey(await readSentences(tx, lessonId)) !== toSentencesKey(sentences)
      ) {
        throw new SentencesChangedError();
      }

      const saved = await tx.orm.public.LessonSentence.where({ lessonId })
        .select("otherSentenceOrders", "otherTranslationOrders", "sentenceId")
        .all();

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
          found(
            tx.orm.public.LessonSentence.where({ lessonId, sentenceId: item.sentenceId }).updateAll(
              {
                otherSentenceOrders: item.otherSentenceOrders,
                otherTranslationOrders: item.otherTranslationOrders,
              },
            ),
          ),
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
  const lessons = await queryRows(
    sql`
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
  `,
    { id: "pg/text@1" },
  );

  return lessons.map((lesson) => lesson.id);
}
