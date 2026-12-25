import { escapeLike } from "./utils";
import { type Filter, type SQL, type TransactionClient, matching, sql, tables } from "./index";

/**
 * Learners' rows are personal and go with them, so deleting a learner first moves what each
 * aggregate needs into the `anonymous_*` tables, with nothing that points back. Each aggregate
 * reads both sources here, so they can't drift apart.
 */

/** Staff and Firebase Test Lab robots (`analytics_disabled`) aren't learners, so their answers never set an item's difficulty. */
function liveFirstAnswers(where: SQL): SQL {
  return sql`
    SELECT item_id, is_correct
    FROM (
      SELECT DISTINCT ON (a.item_id, a.user_id) a.item_id, a.is_correct, a.from_lesson
      FROM attempts a
      JOIN users u ON u.id = a.user_id AND NOT u.analytics_disabled
      WHERE a.item_id IS NOT NULL AND ${where}
      ORDER BY a.item_id, a.user_id, a.answered_at, a.id
    ) first_answer
    WHERE NOT from_lesson`;
}

export function firstAnswersSql(itemIds: SQL): SQL {
  return sql`(
    (${liveFirstAnswers(sql`a.item_id IN (${itemIds})`)})
    UNION ALL
    SELECT item_id, is_correct FROM anonymous_first_answers WHERE item_id IN (${itemIds})
  )`;
}

const FINISHED_MOCK = sql`m.status = 'finished'`;

/** `learner` is a live learner's id, or the random key a deleted learner's mocks share. */
export function mockAnswersSql({
  examBlueprintId,
  mocks,
}: {
  examBlueprintId: string;
  mocks: number;
}): SQL {
  return sql`(
    WITH mocks AS (
      SELECT m.id AS mock_key, m.finished_at
      FROM mock_exams m
      WHERE m.exam_blueprint_id = ${examBlueprintId}::uuid AND ${FINISHED_MOCK}
      UNION ALL
      SELECT DISTINCT mock_key, finished_on::timestamp
      FROM anonymous_mock_answers
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid
      ORDER BY finished_at DESC NULLS LAST
      LIMIT ${mocks}
    )
    SELECT a.user_id AS learner, a.duration_ms
    FROM mocks m JOIN attempts a ON a.mock_exam_id = m.mock_key
    UNION ALL
    SELECT k.learner_key, k.duration_ms
    FROM mocks m JOIN anonymous_mock_answers k ON k.mock_key = m.mock_key
  )`;
}

const CALIBRATION_REPORT = sql`
  score IS NOT NULL AND scale IS NOT NULL AND estimate_low IS NOT NULL AND estimate_high IS NOT NULL`;

export function examReportsSql(examBlueprintId: string): SQL {
  return sql`(
    SELECT score, scale, max_score, estimate_low, estimate_high, reported_at
    FROM exam_results
    WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND ${CALIBRATION_REPORT}
    UNION ALL
    SELECT score, scale, max_score, estimate_low, estimate_high, reported_on::timestamp
    FROM anonymous_exam_results
    WHERE exam_blueprint_id = ${examBlueprintId}::uuid
  )`;
}

/**
 * Run before deleting the learners. It deletes the rows it copies, so a retried deletion never
 * counts a learner twice. `emails` also matches feedback sent signed out, which stays without them.
 */
export async function anonymizeLearnerRecords({
  emails,
  transaction,
  userIds,
}: {
  emails: readonly string[];
  transaction: TransactionClient;
  userIds: readonly string[];
}) {
  const users = sql`${sql.param([...userIds])}::uuid[]`;

  await transaction.execute(sql`
    INSERT INTO anonymous_first_answers (item_id, is_correct)
    SELECT item_id, is_correct FROM (${liveFirstAnswers(sql`a.user_id = ANY(${users})`)}) f`);

  await transaction.execute(sql`
    WITH learners AS (SELECT id, gen_random_uuid() AS learner_key FROM unnest(${users}) id),
    mocks AS (
      SELECT m.id, l.learner_key, gen_random_uuid() AS mock_key, m.exam_blueprint_id,
        m.finished_at::date AS finished_on
      FROM mock_exams m JOIN learners l ON l.id = m.user_id
      WHERE ${FINISHED_MOCK} AND m.exam_blueprint_id IS NOT NULL AND m.finished_at IS NOT NULL
    )
    INSERT INTO anonymous_mock_answers
      (exam_blueprint_id, mock_key, learner_key, finished_on, duration_ms)
    SELECT m.exam_blueprint_id, m.mock_key, m.learner_key, m.finished_on, a.duration_ms
    FROM mocks m JOIN attempts a ON a.mock_exam_id = m.id`);

  await transaction.execute(sql`
    INSERT INTO anonymous_exam_results
      (exam_blueprint_id, score, scale, max_score, estimate_low, estimate_high, reported_on)
    SELECT exam_blueprint_id, score, scale, max_score, estimate_low, estimate_high, reported_at::date
    FROM exam_results
    WHERE user_id = ANY(${users}) AND exam_blueprint_id IS NOT NULL AND ${CALIBRATION_REPORT}`);

  // A company's bill keeps its holds, and each keeps a key of its own so none is made or charged twice.
  await transaction.execute(sql`
    UPDATE brand_holds
    SET user_id = NULL, goal_id = NULL,
      work_key = replace(work_key, user_id::text, gen_random_uuid()::text)
    WHERE user_id = ANY(${users})`);

  const byUser = { userId: { in: [...userIds] } } satisfies Filter<"attempts">;

  await transaction.delete(tables.attempts).where(matching.attempts(byUser));
  await transaction.delete(tables.mockExams).where(matching.mockExams(byUser));
  await transaction.delete(tables.learningEvents).where(matching.learningEvents(byUser));
  await transaction.delete(tables.examResults).where(matching.examResults(byUser));

  await transaction
    .update(tables.feedback)
    .set({ email: null })
    .where(
      matching.feedback({
        OR: [byUser, ...emails.map((email) => ({ email: { ilike: escapeLike(email) } }))],
      }),
    );
}

/**
 * Whoever works at a company stays on its list until somebody takes them out, with no account behind the name and
 * owning nothing. The free course and practice they used stay used. Last in a deletion, once each company of theirs
 * was left in order: it holds their row, which somebody changing the company may be waiting for.
 */
export async function forgetCompanyPeople(
  transaction: TransactionClient,
  userIds: readonly string[],
): Promise<void> {
  const users = sql`${sql.param([...userIds])}::uuid[]`;

  await transaction.execute(sql`
    UPDATE teams_people
    SET user_id = NULL, role = CASE WHEN role = 'owns' THEN 'learns' ELSE role END
    WHERE user_id = ANY(${users})`);

  await transaction.execute(sql`
    UPDATE teams_companies SET free_course_by_id = gen_random_uuid()
    WHERE free_course_by_id = ANY(${users})`);

  await transaction.execute(sql`
    UPDATE teams_companies SET free_practice_by_id = gen_random_uuid()
    WHERE free_practice_by_id = ANY(${users})`);
}
