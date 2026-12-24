import { type Sql, type TransactionClient, executeSql, queryRows, sql } from "@zoonk/db";

type Merge = { id: string; mergeInto: string };
type Reference = { key: Sql; match: Sql; table: Sql };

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
  await executeSql(
    sql`
    DELETE FROM ${table} AS source USING ${table} AS target
    WHERE source.${key} = ${id}::uuid AND target.${key} = ${mergeInto}::uuid AND ${match}
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE ${table} SET ${key} = ${mergeInto}::uuid WHERE ${key} = ${id}::uuid
  `,
    tx,
  );
}

async function mergeLearnedWord(
  tx: TransactionClient,
  { id, mergeInto, text }: Merge & { text: string },
) {
  // Guest linking moves these rows without locking the Word because this table has no foreign key.
  await executeSql(sql`LOCK TABLE learner_words IN SHARE ROW EXCLUSIVE MODE`, tx);

  await executeSql(
    sql`
    WITH moved AS (
      DELETE FROM learner_words WHERE word_id = ${id}::uuid
      RETURNING id, user_id, language, learned_at
    )
    INSERT INTO learner_words (id, user_id, language, word_id, text, learned_at)
    SELECT id, user_id, language, ${mergeInto}::uuid, ${text}, learned_at FROM moved
    ORDER BY user_id
    ON CONFLICT (user_id, word_id) DO UPDATE
    SET learned_at = LEAST(learner_words.learned_at, EXCLUDED.learned_at), text = EXCLUDED.text
  `,
    tx,
  );

  await executeSql(
    sql`
    WITH moved AS (
      DELETE FROM word_meaning_reviews WHERE word_id = ${id}::uuid RETURNING *
    )
    INSERT INTO word_meaning_reviews (user_id, word_id, user_language, meaning, stage, due_on, last_reviewed_at)
    SELECT user_id, ${mergeInto}::uuid, user_language, meaning, stage, due_on, last_reviewed_at FROM moved
    ORDER BY user_id, user_language, meaning
    ON CONFLICT (user_id, word_id, user_language, meaning) DO UPDATE
    SET stage = EXCLUDED.stage, due_on = EXCLUDED.due_on, last_reviewed_at = EXCLUDED.last_reviewed_at
    WHERE EXCLUDED.last_reviewed_at > word_meaning_reviews.last_reviewed_at
  `,
    tx,
  );
}

async function mergePronunciationReview(tx: TransactionClient, { id, mergeInto }: Merge) {
  await queryRows(
    sql`
    SELECT id FROM pronunciation_reviews
    WHERE word_id IN (${id}::uuid, ${mergeInto}::uuid)
    ORDER BY id FOR UPDATE
  `,
    {},
    tx,
  );

  await executeSql(
    sql`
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
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE pronunciation_reviews AS target SET sentence_id = source.sentence_id
    FROM pronunciation_reviews AS source
    WHERE target.word_id = ${mergeInto}::uuid AND source.word_id = ${id}::uuid AND ${USER}
      AND target.sentence_id IS NULL AND source.sentence_id IS NOT NULL
  `,
    tx,
  );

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
  await tx.orm.public.Step.where({ wordId: id }).updateAndCount({ wordId: mergeInto });
  await mergeLearnedWord(tx, { id, mergeInto, text });
}

export async function mergeSentenceReferences(tx: TransactionClient, { id, mergeInto }: Merge) {
  await mergeReference(
    tx,
    { key: SENTENCE_ID, match: LESSON, table: sql`lesson_sentences` },
    { id, mergeInto },
  );

  await tx.orm.public.PronunciationReview.where({ sentenceId: id }).updateAndCount({
    sentenceId: mergeInto,
  });

  await tx.orm.public.Step.where({ sentenceId: id }).updateAndCount({ sentenceId: mergeInto });
}
