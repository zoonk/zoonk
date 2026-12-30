import { type SQL, type TransactionClient, eq, sql, tables } from "@zoonk/db";

type Merge = { id: string; mergeInto: string };
type Reference = { key: SQL; match: SQL; table: SQL };

const WORD_ID = sql`word_id`;
const SENTENCE_ID = sql`sentence_id`;
const USER = sql`target.user_id = source.user_id`;
const LESSON = sql`target.lesson_id = source.lesson_id`;
const REVIEW = { key: WORD_ID, match: USER, table: sql`pronunciation_reviews` };

async function mergeReference(
  tx: TransactionClient,
  { key, match, table }: Reference,
  { id, mergeInto }: Merge,
) {
  await tx.execute(sql`
    DELETE FROM ${table} AS source USING ${table} AS target
    WHERE source.${key} = ${id}::uuid AND target.${key} = ${mergeInto}::uuid AND ${match}
  `);

  await tx.execute(sql`
    UPDATE ${table} SET ${key} = ${mergeInto}::uuid WHERE ${key} = ${id}::uuid
  `);
}

async function mergeLearnedWord(
  tx: TransactionClient,
  { id, mergeInto, text }: Merge & { text: string },
) {
  const isFresher = sql`
    COALESCE(EXCLUDED.recalled_on, EXCLUDED.learned_at::date)
      > COALESCE(learner_words.recalled_on, learner_words.learned_at::date)
  `;

  // Guest linking moves these rows without locking the Word because this table has no foreign key.
  await tx.execute(sql`LOCK TABLE learner_words IN SHARE ROW EXCLUSIVE MODE`);

  await tx.execute(sql`
    WITH moved AS (
      DELETE FROM learner_words WHERE word_id = ${id}::uuid
      RETURNING id, user_id, language, learned_at, stage, due_on, recalled_on
    )
    INSERT INTO learner_words (id, user_id, language, word_id, text, learned_at, stage, due_on, recalled_on)
    SELECT id, user_id, language, ${mergeInto}::uuid, ${text}, learned_at, stage, due_on, recalled_on FROM moved
    ORDER BY user_id
    ON CONFLICT (user_id, word_id) DO UPDATE
    SET learned_at = LEAST(learner_words.learned_at, EXCLUDED.learned_at), text = EXCLUDED.text,
      stage = CASE WHEN ${isFresher} THEN EXCLUDED.stage ELSE learner_words.stage END,
      due_on = CASE WHEN ${isFresher} THEN EXCLUDED.due_on ELSE learner_words.due_on END,
      recalled_on = CASE WHEN ${isFresher} THEN EXCLUDED.recalled_on ELSE learner_words.recalled_on END
  `);

  await tx.execute(sql`
    WITH moved AS (
      DELETE FROM word_meaning_reviews WHERE word_id = ${id}::uuid RETURNING *
    )
    INSERT INTO word_meaning_reviews (user_id, word_id, user_language, meaning, stage, due_on, last_reviewed_at)
    SELECT user_id, ${mergeInto}::uuid, user_language, meaning, stage, due_on, last_reviewed_at FROM moved
    ORDER BY user_id, user_language, meaning
    ON CONFLICT (user_id, word_id, user_language, meaning) DO UPDATE
    SET stage = EXCLUDED.stage, due_on = EXCLUDED.due_on, last_reviewed_at = EXCLUDED.last_reviewed_at
    WHERE EXCLUDED.last_reviewed_at > word_meaning_reviews.last_reviewed_at
  `);
}

async function mergePronunciationReview(tx: TransactionClient, { id, mergeInto }: Merge) {
  await tx.execute(sql`
    SELECT id FROM pronunciation_reviews
    WHERE word_id IN (${id}::uuid, ${mergeInto}::uuid)
    ORDER BY id FOR UPDATE
  `);

  await tx.execute(sql`
    UPDATE pronunciation_reviews AS target SET
      stage = source.stage,
      due_at = source.due_at,
      sentence_id = COALESCE(source.sentence_id, target.sentence_id),
      user_language = source.user_language,
      last_reviewed_at = source.last_reviewed_at,
      updated_at = GREATEST(source.updated_at, target.updated_at)
    FROM pronunciation_reviews AS source
    WHERE target.word_id = ${mergeInto}::uuid AND source.word_id = ${id}::uuid AND ${USER}
      AND (source.stage, COALESCE(source.last_reviewed_at, '-infinity'::timestamp), source.updated_at)
        > (target.stage, COALESCE(target.last_reviewed_at, '-infinity'::timestamp), target.updated_at)
  `);

  await tx.execute(sql`
    UPDATE pronunciation_reviews AS target SET sentence_id = source.sentence_id
    FROM pronunciation_reviews AS source
    WHERE target.word_id = ${mergeInto}::uuid AND source.word_id = ${id}::uuid AND ${USER}
      AND target.sentence_id IS NULL AND source.sentence_id IS NOT NULL
  `);

  await mergeReference(tx, REVIEW, { id, mergeInto });
}

export async function mergeWordReferences(
  tx: TransactionClient,
  { id, mergeInto, text }: Merge & { text: string },
) {
  await mergeReference(
    tx,
    { key: WORD_ID, match: LESSON, table: sql`lesson_words` },
    { id, mergeInto },
  );

  await mergeReference(
    tx,
    {
      key: WORD_ID,
      match: sql`target.user_language = source.user_language`,
      table: sql`word_pronunciations`,
    },
    { id, mergeInto },
  );

  await mergePronunciationReview(tx, { id, mergeInto });
  await tx.update(tables.steps).set({ wordId: mergeInto }).where(eq(tables.steps.wordId, id));
  await mergeLearnedWord(tx, { id, mergeInto, text });
}

export async function mergeSentenceReferences(tx: TransactionClient, { id, mergeInto }: Merge) {
  await mergeReference(
    tx,
    { key: SENTENCE_ID, match: LESSON, table: sql`lesson_sentences` },
    { id, mergeInto },
  );

  await tx
    .update(tables.pronunciationReviews)
    .set({ sentenceId: mergeInto })
    .where(eq(tables.pronunciationReviews.sentenceId, id));

  await tx
    .update(tables.steps)
    .set({ sentenceId: mergeInto })
    .where(eq(tables.steps.sentenceId, id));
}
