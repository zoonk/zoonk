import { type TransactionClient } from "@zoonk/db";

export type GuestLinkContext = {
  guestUserId: string;
  transaction: TransactionClient;
  userId: string;
};

async function moveLearnerSkills({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM learner_skills
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO learner_skills (id, user_id, skill_id, state, stability, difficulty, due, last_reviewed_at, reps, lapses, recall_days, created_at, updated_at)
    SELECT id, ${userId}::uuid, skill_id, state, stability, difficulty, due, last_reviewed_at, reps, lapses, recall_days, created_at, updated_at
    FROM guest_rows
    ORDER BY skill_id
    ON CONFLICT (user_id, skill_id) DO NOTHING
  `;
}

async function moveMilestones({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM milestones
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO milestones (id, user_id, kind, key, earned_at, shown_at)
    SELECT id, ${userId}::uuid, kind, key, earned_at, shown_at
    FROM guest_rows
    ORDER BY kind, key
    ON CONFLICT (user_id, kind, key) DO NOTHING
  `;
}

/** A guest's certificates are never issued, so on a key the account holds the account's row stays. */
async function moveCertificates({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM certificates
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO certificates (id, user_id, kind, key, code, goal_id, course_id, language, target_language, level, course_level, title, details, completed_on, shown_at, issued_at, created_at)
    SELECT id, ${userId}::uuid, kind, key, code, goal_id, course_id, language, target_language, level, course_level, title, details, completed_on, shown_at, issued_at, created_at
    FROM guest_rows
    ORDER BY kind, key
    ON CONFLICT (user_id, kind, key) DO NOTHING
  `;
}

async function moveCodeRuns({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    UPDATE code_runs AS guest
    SET user_id = ${userId}::uuid,
        request_id = CASE WHEN EXISTS (
          SELECT 1 FROM code_runs AS account
          WHERE account.user_id = ${userId}::uuid AND account.request_id = guest.request_id
        ) THEN gen_random_uuid() ELSE guest.request_id END
    WHERE guest.user_id = ${guestUserId}::uuid
  `;
}

async function moveUsageRecords({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM usage_records
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO usage_records (id, user_id, kind, target_id, generated, cost_micros, guest_spend_micros, seconds, created_at, counted_at, sponsor_organization_id)
    SELECT id, ${userId}::uuid, kind, target_id, generated, cost_micros, guest_spend_micros, seconds, created_at, counted_at, sponsor_organization_id
    FROM guest_rows
    ORDER BY kind, target_id
    ON CONFLICT (user_id, kind, target_id) DO UPDATE
    SET counted_at = LEAST(usage_records.counted_at, EXCLUDED.counted_at)
    WHERE EXCLUDED.counted_at IS NOT NULL
      AND (usage_records.counted_at IS NULL OR EXCLUDED.counted_at < usage_records.counted_at)
  `;
}

/** A source the account found through research and the guest uploaded stays the guest's upload. */
async function moveLearnerSources({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM learner_sources
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO learner_sources (id, user_id, source_id, origin, organization_ids, created_at)
    SELECT id, ${userId}::uuid, source_id, origin, organization_ids, created_at
    FROM guest_rows
    ORDER BY source_id
    ON CONFLICT (user_id, source_id) DO UPDATE
    SET origin = CASE WHEN EXCLUDED.origin = 'upload' THEN EXCLUDED.origin ELSE learner_sources.origin END,
      organization_ids = ARRAY(
        SELECT DISTINCT unnest(learner_sources.organization_ids || EXCLUDED.organization_ids)
      )
  `;
}

async function moveLearnerWords({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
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
  `;

  await transaction.$executeRaw`
    WITH moved AS (
      DELETE FROM word_meaning_reviews WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO word_meaning_reviews (user_id, word_id, user_language, meaning, stage, due_on, last_reviewed_at)
    SELECT ${userId}::uuid, word_id, user_language, meaning, stage, due_on, last_reviewed_at FROM moved
    ORDER BY word_id, user_language, meaning
    ON CONFLICT (user_id, word_id, user_language, meaning) DO UPDATE
    SET stage = EXCLUDED.stage, due_on = EXCLUDED.due_on, last_reviewed_at = EXCLUDED.last_reviewed_at
    WHERE EXCLUDED.last_reviewed_at > word_meaning_reviews.last_reviewed_at
  `;
}

async function moveMemoryInsights({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM memory_insights
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO memory_insights (id, user_id, goal_id, local_date, kind, message, payload, status, input_hash, responded_at, model, prompt_version, run_id, generated_at, created_at)
    SELECT id, ${userId}::uuid, goal_id, local_date, kind, message, payload, status, input_hash, responded_at, model, prompt_version, run_id, generated_at, created_at
    FROM guest_rows
    ORDER BY local_date
    ON CONFLICT (user_id, local_date) DO NOTHING
  `;
}

async function moveGoalUnderstandings({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM goal_understandings
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO goal_understandings (id, user_id, language, normalized_prompt, result, model, prompt_version, run_id, generated_at, created_at, updated_at)
    SELECT id, ${userId}::uuid, language, normalized_prompt, result, model, prompt_version, run_id, generated_at, created_at, updated_at
    FROM guest_rows
    ORDER BY language, normalized_prompt
    ON CONFLICT (user_id, language, normalized_prompt) DO NOTHING
  `;
}

/**
 * The account keeps its own review of a word both practiced, so a held take of the guest's review
 * counts toward the account's instead of a review that's gone.
 */
async function movePronunciationReviews({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    UPDATE spoken_takes AS take
    SET question_id = account_review.id
    FROM pronunciation_reviews AS guest_review
    JOIN pronunciation_reviews AS account_review
      ON account_review.word_id = guest_review.word_id AND account_review.user_id = ${userId}::uuid
    WHERE guest_review.user_id = ${guestUserId}::uuid
      AND take.surface = 'review'
      AND take.question_id = guest_review.id
  `;

  await transaction.$executeRaw`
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
  `;
}

async function moveStepExampleLines({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM step_example_lines
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO step_example_lines (id, user_id, step_id, text, context_key, model, prompt_version, run_id, generated_at, created_at, updated_at)
    SELECT id, ${userId}::uuid, step_id, text, context_key, model, prompt_version, run_id, generated_at, created_at, updated_at
    FROM guest_rows
    ORDER BY step_id
    ON CONFLICT (user_id, step_id) DO NOTHING
  `;
}

/** Each move deletes and reinserts in one statement, so concurrent account writes resolve at the unique constraint. */
async function moveSavedMindMaps({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM saved_mind_maps
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO saved_mind_maps (id, user_id, kind, target_id, title, goal_id, created_at)
    SELECT id, ${userId}::uuid, kind, target_id, title, goal_id, created_at
    FROM guest_rows
    ORDER BY kind, target_id
    ON CONFLICT (user_id, kind, target_id) DO NOTHING
  `;
}

/** A map the account already saved keeps the account's row; a guest's request keeps its own key. */
async function moveLearnerMindMaps({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM learner_mind_maps
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO learner_mind_maps (id, user_id, client_key, input_hash, language, words, source_ids, status, origin, run_id, title, near_map_ids, mind_map_id, created_at, updated_at)
    SELECT id, ${userId}::uuid, client_key, input_hash, language, words, source_ids, status, origin, run_id, title, near_map_ids, mind_map_id, created_at, updated_at
    FROM guest_rows
    ORDER BY client_key
    ON CONFLICT (user_id, client_key) DO NOTHING
  `;
}

async function moveSavedLessons({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM saved_lessons
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO saved_lessons (id, user_id, lesson_id, title, goal_id, created_at)
    SELECT id, ${userId}::uuid, lesson_id, title, goal_id, created_at
    FROM guest_rows
    ORDER BY lesson_id
    ON CONFLICT (user_id, lesson_id) DO NOTHING
  `;
}

/** A script the account already chose for a language stays; the guest's fills the others. */
async function moveLearnerLanguages({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM learner_languages
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO learner_languages (id, user_id, language, reading_script, created_at, updated_at)
    SELECT id, ${userId}::uuid, language, reading_script, created_at, updated_at
    FROM guest_rows
    ORDER BY language
    ON CONFLICT (user_id, language) DO NOTHING
  `;
}

/** Both sides' ties to a company become one; the goal the guest was just on stays the current one there. */
async function moveBrandPeople({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.$executeRaw`
    WITH guest_rows AS (
      DELETE FROM brand_people
      WHERE user_id = ${guestUserId}::uuid
      RETURNING *
    )
    INSERT INTO brand_people (organization_id, user_id, consented_at, followed_at, news_seen_at, current_goal_id, created_at, updated_at)
    SELECT organization_id, ${userId}::uuid, consented_at, followed_at, news_seen_at, current_goal_id, created_at, now()
    FROM guest_rows
    ORDER BY organization_id
    ON CONFLICT (organization_id, user_id) DO UPDATE SET
      consented_at = COALESCE(brand_people.consented_at, EXCLUDED.consented_at),
      followed_at = COALESCE(brand_people.followed_at, EXCLUDED.followed_at),
      news_seen_at = GREATEST(brand_people.news_seen_at, EXCLUDED.news_seen_at),
      current_goal_id = COALESCE(EXCLUDED.current_goal_id, brand_people.current_goal_id),
      updated_at = now()
  `;
}

export async function moveKeyedRows(context: GuestLinkContext) {
  await moveLearnerSkills(context);
  await moveMilestones(context);
  await moveCertificates(context);
  await moveCodeRuns(context);
  await moveUsageRecords(context);
  await moveLearnerSources(context);
  await moveLearnerWords(context);
  await moveMemoryInsights(context);
  await moveGoalUnderstandings(context);
  await movePronunciationReviews(context);
  await moveStepExampleLines(context);
  await moveSavedMindMaps(context);
  await moveLearnerMindMaps(context);
  await moveSavedLessons(context);
  await moveLearnerLanguages(context);
  await moveBrandPeople(context);
}
