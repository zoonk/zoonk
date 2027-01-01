import { sql, tables } from "@zoonk/db";
import { type GuestLinkContext, moveRows, takeGuestRow } from "./move-rows";

async function moveCodeRuns({ guestUserId, transaction, userId }: GuestLinkContext) {
  await transaction.execute(sql`
    UPDATE code_runs AS guest
    SET user_id = ${userId}::uuid,
        request_id = CASE WHEN EXISTS (
          SELECT 1 FROM code_runs AS account
          WHERE account.user_id = ${userId}::uuid AND account.request_id = guest.request_id
        ) THEN gen_random_uuid() ELSE guest.request_id END
    WHERE guest.user_id = ${guestUserId}::uuid
  `);
}

function moveUsageRecords(context: GuestLinkContext) {
  return moveRows(context, {
    key: [tables.usageRecords.kind, tables.usageRecords.targetId],
    table: tables.usageRecords,
    update: sql`counted_at = LEAST(usage_records.counted_at, EXCLUDED.counted_at)`,
  });
}

/** The account keeps its memory of a skill, with the last time either side was taught it. */
function moveLearnerSkills(context: GuestLinkContext) {
  return moveRows(context, {
    key: [tables.learnerSkills.skillId],
    table: tables.learnerSkills,
    update: sql`helped_at = GREATEST(learner_skills.helped_at, EXCLUDED.helped_at)`,
  });
}

/** Only one practice is open per scope, so an earlier day's ends for the guest's, as starting one does. */
async function moveMistakePracticeRounds(context: GuestLinkContext) {
  const { guestUserId, transaction, userId } = context;

  await transaction.execute(sql`
    UPDATE mistake_practice_rounds AS account SET ended_at = now()
    FROM mistake_practice_rounds AS guest
    WHERE account.user_id = ${userId}::uuid AND guest.user_id = ${guestUserId}::uuid
      AND account.scope = guest.scope AND account.local_date < guest.local_date
      AND account.ended_at IS NULL AND guest.ended_at IS NULL
  `);

  await moveRows(context, {
    key: [tables.mistakePracticeRounds.id],
    table: tables.mistakePracticeRounds,
  });
}

/** A source the account found through research and the guest uploaded stays the guest's upload. */
function moveLearnerSources(context: GuestLinkContext) {
  return moveRows(context, {
    key: [tables.learnerSources.sourceId],
    table: tables.learnerSources,
    update: sql`
      origin = CASE WHEN EXCLUDED.origin = 'upload' THEN EXCLUDED.origin ELSE learner_sources.origin END,
      organization_ids = ARRAY(
        SELECT DISTINCT unnest(learner_sources.organization_ids || EXCLUDED.organization_ids)
      )`,
  });
}

/**
 * A word both learned keeps the schedule of whoever met it last, and the day it was first learned.
 */
function moveLearnerWords(context: GuestLinkContext) {
  const isFresher = sql`
    COALESCE(EXCLUDED.recalled_on, EXCLUDED.learned_at::date)
      > COALESCE(learner_words.recalled_on, learner_words.learned_at::date)
  `;

  return moveRows(context, {
    key: [tables.learnerWords.wordId],
    table: tables.learnerWords,
    update: sql`
      learned_at = LEAST(learner_words.learned_at, EXCLUDED.learned_at),
      stage = CASE WHEN ${isFresher} THEN EXCLUDED.stage ELSE learner_words.stage END,
      due_on = CASE WHEN ${isFresher} THEN EXCLUDED.due_on ELSE learner_words.due_on END,
      recalled_on = CASE WHEN ${isFresher} THEN EXCLUDED.recalled_on ELSE learner_words.recalled_on END`,
  });
}

function moveWordMeaningReviews(context: GuestLinkContext) {
  const { wordMeaningReviews } = tables;

  return moveRows(context, {
    key: [wordMeaningReviews.wordId, wordMeaningReviews.userLanguage, wordMeaningReviews.meaning],
    table: wordMeaningReviews,
    update: sql`${takeGuestRow(wordMeaningReviews)}
      WHERE EXCLUDED.last_reviewed_at > word_meaning_reviews.last_reviewed_at`,
  });
}

/**
 * A word both practiced keeps the account's row, so a held take of the guest's review counts toward
 * it, on the schedule of whoever said it last. A review with no sentence is never due.
 */
async function movePronunciationReviews(context: GuestLinkContext) {
  const { guestUserId, transaction, userId } = context;

  await transaction.execute(sql`
    UPDATE spoken_takes AS take
    SET question_id = account_review.id
    FROM pronunciation_reviews AS guest_review
    JOIN pronunciation_reviews AS account_review
      ON account_review.word_id = guest_review.word_id AND account_review.user_id = ${userId}::uuid
    WHERE guest_review.user_id = ${guestUserId}::uuid
      AND take.surface = 'review'
      AND take.question_id = guest_review.id
  `);

  await moveRows(context, {
    key: [tables.pronunciationReviews.wordId],
    table: tables.pronunciationReviews,
    update: sql`${takeGuestRow(tables.pronunciationReviews)}
      WHERE EXCLUDED.sentence_id IS NOT NULL
        AND EXCLUDED.updated_at > pronunciation_reviews.updated_at`,
  });
}

/** Both sides' ties to a company become one; the goal the guest was just on stays the current one there. */
function moveBrandPeople(context: GuestLinkContext) {
  return moveRows(context, {
    key: [tables.brandPeople.organizationId],
    table: tables.brandPeople,
    update: sql`
      consented_at = COALESCE(brand_people.consented_at, EXCLUDED.consented_at),
      follow_agreed_at = COALESCE(brand_people.follow_agreed_at, EXCLUDED.follow_agreed_at),
      current_goal_id = COALESCE(EXCLUDED.current_goal_id, brand_people.current_goal_id),
      updated_at = now()`,
  });
}

function moveFollows(context: GuestLinkContext) {
  const { follows } = tables;

  return moveRows(context, {
    key: [follows.organizationId, follows.productId, follows.personId, follows.handoverId],
    table: follows,
    update: sql`seen_at = GREATEST(follows.seen_at, EXCLUDED.seen_at)`,
  });
}

/**
 * Tables where the account's row stays when both have one, such as a script it chose for a language
 * or a map it saved. A guest's certificates are never issued, so its own stays too.
 */
const ACCOUNT_ROW_STAYS = [
  { key: [tables.milestones.kind, tables.milestones.key], table: tables.milestones },
  { key: [tables.certificates.kind, tables.certificates.key], table: tables.certificates },
  {
    key: [tables.goalUnderstandings.language, tables.goalUnderstandings.normalizedPrompt],
    table: tables.goalUnderstandings,
  },
  { key: [tables.stepExampleLines.stepId], table: tables.stepExampleLines },
  { key: [tables.savedMindMaps.kind, tables.savedMindMaps.targetId], table: tables.savedMindMaps },
  { key: [tables.learnerMindMaps.clientKey], table: tables.learnerMindMaps },
  { key: [tables.savedLessons.lessonId], table: tables.savedLessons },
  { key: [tables.learnerLanguages.language], table: tables.learnerLanguages },
  { key: [tables.mockItemUses.itemId], table: tables.mockItemUses },
  { key: [tables.blocks.blockedId], table: tables.blocks },
];

export async function moveKeyedRows(context: GuestLinkContext) {
  for (const { key, table } of ACCOUNT_ROW_STAYS) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction runs one statement at a time.
    await moveRows(context, { key, table });
  }

  await moveLearnerSkills(context);
  await moveMistakePracticeRounds(context);
  await moveCodeRuns(context);
  await moveUsageRecords(context);
  await moveLearnerSources(context);
  await moveLearnerWords(context);
  await moveWordMeaningReviews(context);
  await movePronunciationReviews(context);
  await moveBrandPeople(context);
  await moveFollows(context);
}
