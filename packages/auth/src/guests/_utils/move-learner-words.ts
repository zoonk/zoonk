import { executeSql, sql } from "@zoonk/db";
import { type GuestLinkContext } from "./merge-keyed-rows";

export async function moveLearnerWords({ guestUserId, transaction, userId }: GuestLinkContext) {
  await executeSql(
    sql`
    WITH guest_words AS (
      DELETE FROM learner_words
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO learner_words (id, user_id, language, word_id, text, learned_at)
    SELECT id, ${userId}::uuid, language, word_id, text, learned_at
    FROM guest_words
    ORDER BY word_id
    ON CONFLICT (user_id, word_id) DO NOTHING
  `,
    transaction,
  );

  await executeSql(
    sql`
    WITH moved AS (
      DELETE FROM word_meaning_reviews WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO word_meaning_reviews (user_id, word_id, user_language, meaning, stage, due_on, last_reviewed_at)
    SELECT ${userId}::uuid, word_id, user_language, meaning, stage, due_on, last_reviewed_at FROM moved
    ORDER BY word_id, user_language, meaning
    ON CONFLICT (user_id, word_id, user_language, meaning) DO UPDATE
    SET stage = EXCLUDED.stage, due_on = EXCLUDED.due_on, last_reviewed_at = EXCLUDED.last_reviewed_at
    WHERE EXCLUDED.last_reviewed_at > word_meaning_reviews.last_reviewed_at
  `,
    transaction,
  );
}

/**
 * The account keeps its own review of a word both practiced, so a held take of the guest's review
 * counts toward the account's instead of a review that's gone.
 */
export async function movePronunciationReviews({
  guestUserId,
  transaction,
  userId,
}: GuestLinkContext) {
  await executeSql(
    sql`
    UPDATE spoken_takes AS take
    SET question_id = account_review.id
    FROM pronunciation_reviews AS guest_review
    JOIN pronunciation_reviews AS account_review
      ON account_review.word_id = guest_review.word_id AND account_review.user_id = ${userId}::uuid
    WHERE guest_review.user_id = ${guestUserId}::uuid
      AND take.surface = 'review'
      AND take.question_id = guest_review.id
  `,
    transaction,
  );

  await executeSql(
    sql`
    WITH guest_rows AS (
      DELETE FROM pronunciation_reviews
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO pronunciation_reviews (id, user_id, word_id, language, user_language, stage, due_at, last_reviewed_at, created_at, updated_at)
    SELECT id, ${userId}::uuid, word_id, language, user_language, stage, due_at, last_reviewed_at, created_at, updated_at
    FROM guest_rows
    ORDER BY word_id
    ON CONFLICT (user_id, word_id) DO NOTHING
  `,
    transaction,
  );
}
