import "server-only";
import { type TransactionClient, asc, db, sql } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { startSchedule } from "./word-schedule";

/**
 * A finished lesson's words come back the next day, whether they were answered right or not. One
 * learned before keeps the schedule it has, and gets its first when it never had any.
 */
export async function learnLessonWords(
  tx: TransactionClient,
  {
    learnedAt,
    stepIds,
    timeZone,
    userId,
  }: {
    learnedAt: Date;
    /** The lesson's screens, of whichever version the learner played. */
    stepIds: readonly string[];
    timeZone: string;
    userId: string;
  },
): Promise<void> {
  const { dueOn } = startSchedule(getDateInTimeZone({ date: learnedAt, timeZone }));

  // The key-share lock keeps a staff merge from deleting a word before its row here is saved.
  await tx.execute(sql`
    WITH taught AS (
      SELECT word.id, word.word, word.target_language FROM words AS word
      WHERE word.id IN (
        SELECT step.word_id FROM library_steps AS step
        WHERE step.id = ANY(${sql.param([...stepIds])}::uuid[])
          AND step.kind IN ('vocabulary', 'translation')
      )
      ORDER BY word.id FOR KEY SHARE OF word
    )
    INSERT INTO learner_words (user_id, word_id, language, text, due_on)
    SELECT ${userId}::uuid, id, target_language, word, ${dueOn}::date FROM taught
    ON CONFLICT (user_id, word_id) DO UPDATE SET due_on = EXCLUDED.due_on
    WHERE learner_words.due_on IS NULL
  `);
}

export async function readTaughtWords(stepIds: string[]) {
  const rows = await db.query.steps.findMany({
    columns: {},
    orderBy: { wordId: "asc" },
    where: { id: { in: stepIds }, kind: { in: ["vocabulary", "translation"] } },
    with: { word: { columns: { id: true, targetLanguage: true, word: true } } },
  });

  return rows.flatMap(({ word }) => (word ? [word] : []));
}

export async function readReviewWords(lessonIds: string[]) {
  if (lessonIds.length === 0) {
    return { sentences: [], taught: [] };
  }

  const where = { lessonId: { in: lessonIds } };

  const [taught, sentences] = await Promise.all([
    db.query.lessonWords.findMany({
      columns: { lessonId: true, translation: true, wordId: true },
      orderBy: (row) => [asc(row.lessonId), asc(row.position)],
      where,
    }),
    db.query.lessonSentences.findMany({
      columns: { lessonId: true, translation: true },
      orderBy: (row) => [asc(row.lessonId), asc(row.position)],
      where,
      with: { sentence: { columns: { sentence: true } } },
    }),
  ]);

  return { sentences, taught };
}
