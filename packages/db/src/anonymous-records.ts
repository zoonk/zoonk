import { type Sql, type TransactionClient, executeSql, likePattern, or, sql } from "./index";

/**
 * Learners' rows are personal and go with them, so deleting a learner first moves what each
 * aggregate needs into the `anonymous_*` tables, with nothing that points back. Each aggregate
 * reads both sources here, so they can't drift apart.
 */

/** Staff and Firebase Test Lab robots (`analytics_disabled`) aren't learners, so their answers never set an item's difficulty. */
function liveFirstAnswers(where: Sql): Sql {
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

export function firstAnswersSql(itemIds: Sql): Sql {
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
}): Sql {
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

export function examReportsSql(examBlueprintId: string): Sql {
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
  const users = sql`${[...userIds]}::uuid[]`;

  await executeSql(
    sql`
    INSERT INTO anonymous_first_answers (item_id, is_correct)
    SELECT item_id, is_correct FROM (${liveFirstAnswers(sql`a.user_id = ANY(${users})`)}) f`,
    transaction,
  );

  await executeSql(
    sql`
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
    FROM mocks m JOIN attempts a ON a.mock_exam_id = m.id`,
    transaction,
  );

  await executeSql(
    sql`
    INSERT INTO anonymous_exam_results
      (exam_blueprint_id, score, scale, max_score, estimate_low, estimate_high, reported_on)
    SELECT exam_blueprint_id, score, scale, max_score, estimate_low, estimate_high, reported_at::date
    FROM exam_results
    WHERE user_id = ANY(${users}) AND exam_blueprint_id IS NOT NULL AND ${CALIBRATION_REPORT}`,
    transaction,
  );

  // A company's bill keeps its holds, and each keeps a key of its own so none is made or charged twice.
  await executeSql(
    sql`
    UPDATE brand_holds
    SET user_id = NULL, goal_id = NULL,
      work_key = replace(work_key, user_id::text, gen_random_uuid()::text)
    WHERE user_id = ANY(${users})`,
    transaction,
  );

  await transaction.orm.public.Attempt.where((row) => row.userId.in([...userIds])).deleteAndCount();

  await transaction.orm.public.MockExam.where((row) =>
    row.userId.in([...userIds]),
  ).deleteAndCount();

  await transaction.orm.public.LearningEvent.where((row) =>
    row.userId.in([...userIds]),
  ).deleteAndCount();

  await transaction.orm.public.ExamResult.where((row) =>
    row.userId.in([...userIds]),
  ).deleteAndCount();

  await transaction.orm.public.Feedback.where((row) =>
    or(
      row.userId.in([...userIds]),
      ...emails.map((email) => row.email.ilike(likePattern.equals(email))),
    ),
  ).updateAndCount({ email: null });
}
