import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";
import { handedInSql } from "../../exams/mocks/_utils/handed-in-mock";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { NOTICE_SOURCE } from "../../plans/plan-change-contract";
import { ONBOARDING_STEP_KEYS, type OnboardingStepKey } from "../catalog";

const BOOLEAN = "pg/bool@1" as const;

/**
 * What the learner did, read from records their own writes leave, account-wide. Skips, defaults
 * and required details never count: an answer counts only when the goal holds its value, and
 * neither an answer read from their goals nor a change the system made to their plan counts.
 */
export async function loadEarnedSteps(
  client: TransactionClient,
  userId: string,
): Promise<OnboardingStepKey[]> {
  const [row] = await queryRows(
    sql`
    WITH own_goals AS (
      SELECT id, kind, details, plan_revealed_at, opening_lesson_id, status
      FROM goals WHERE user_id = ${userId}::uuid
    ), study_goals AS (
      SELECT * FROM own_goals WHERE kind <> 'explain'
    ), own_plans AS (
      SELECT plans.id FROM plans JOIN study_goals ON study_goals.id = plans.goal_id
    ), finished_blocks AS (
      SELECT b.kind, b.payload FROM study_session_blocks b
      JOIN study_sessions s ON s.id = b.session_id
      WHERE s.user_id = ${userId}::uuid AND b.status = 'completed'
    ), events AS (
      SELECT kind, lesson_kind, content_ids, correct_answers, incorrect_answers
      FROM learning_events WHERE user_id = ${userId}::uuid AND ended_at IS NOT NULL
    ), edits AS (
      SELECT kind, payload FROM plan_changes
      WHERE plan_id IN (SELECT id FROM own_plans) AND status IN ('applied', 'undone')
    )
    SELECT
      EXISTS (SELECT 1 FROM study_goals) AS "goal",
      (
        EXISTS (SELECT 1 FROM profile_answers
          WHERE user_id = ${userId}::uuid AND outcome = 'answered' AND origin = 'said')
        OR EXISTS (SELECT 1 FROM study_goals WHERE
          (details->'answered' ? 'level' AND (coalesce(details->>'level', '') <> ''
            OR coalesce(details->'knownSubjects', '[]'::jsonb) <> '[]'::jsonb))
          OR (details->'answered' ? 'purpose'
            AND coalesce(details->>'purpose', 'other') NOT IN ('', 'other'))
          OR (details->'answered' ? 'role' AND (coalesce(details->>'role', '') <> ''
            OR coalesce(details->>'targetPosition', '') <> ''))
          OR (details->'answered' ? 'reason' AND details ? 'reasonChoice')
          OR (details->'answered' ? 'target' AND (details ? 'targetNote'
            OR details ? 'targetPosition' OR details ? 'targetScore'))
          OR jsonb_typeof(details->'placementTest'->'result') = 'object'
          OR jsonb_typeof(details->'levelTest'->'lastResult') = 'object')
      ) AS "personalize",
      (
        EXISTS (SELECT 1 FROM plan_items
          WHERE plan_id IN (SELECT id FROM own_plans)
          AND kind IN ('chapter', 'lesson') AND status = 'done')
        OR EXISTS (SELECT 1 FROM events JOIN study_goals
          ON study_goals.opening_lesson_id::text = events.content_ids->>'lessonId'
          WHERE events.kind IN ('lesson', 'review')
          AND events.lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND})
      ) AS "lesson",
      EXISTS (SELECT 1 FROM study_goals WHERE plan_revealed_at IS NOT NULL) AS "plan",
      EXISTS (SELECT 1 FROM tutor_question_activity WHERE user_id = ${userId}::uuid) AS "askBuddy",
      EXISTS (SELECT 1 FROM own_goals WHERE kind = 'explain' AND status = 'completed') AS "explain",
      EXISTS (SELECT 1 FROM learner_mind_maps WHERE user_id = ${userId}::uuid
        AND status = 'linked' AND origin IN ('made', 'reused')) AS "mindMap",
      EXISTS (SELECT 1 FROM saved_lessons WHERE user_id = ${userId}::uuid) AS "saveLesson",
      EXISTS (SELECT 1 FROM goal_sources JOIN own_goals ON own_goals.id = goal_sources.goal_id
        WHERE goal_sources.origin = 'upload') AS "upload",
      EXISTS (SELECT 1 FROM edits WHERE kind = 'edited'
        AND coalesce(payload->>'source', 'system') NOT IN ('system', ${NOTICE_SOURCE})) AS "editPlan",
      EXISTS (SELECT 1 FROM finished_blocks WHERE kind = 'practice') AS "pathPractice",
      (
        EXISTS (SELECT 1 FROM finished_blocks WHERE kind = 'review')
        OR EXISTS (SELECT 1 FROM events WHERE kind = 'review'
          AND lesson_kind IS DISTINCT FROM 'pronunciationReview'
          AND lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND})
      ) AS "review",
      EXISTS (SELECT 1 FROM mistake_practice_rounds WHERE user_id = ${userId}::uuid
        AND ended_at IS NOT NULL AND jsonb_array_length(steps) > 0) AS "mistakes",
      EXISTS (SELECT 1 FROM events WHERE kind = 'checkpoint'
        AND lesson_kind IN ('boss', 'finalBoss')) AS "challenge",
      EXISTS (SELECT 1 FROM study_goals WHERE kind = 'learn') AS "courseGoal",
      EXISTS (SELECT 1 FROM study_goals WHERE kind = 'learn'
        AND jsonb_typeof(details->'placementTest'->'result') = 'object') AS "placement",
      EXISTS (SELECT 1 FROM test_outs WHERE user_id = ${userId}::uuid
        AND chapter_id IS NOT NULL AND finished_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM events
          WHERE events.content_ids->>'testOutId' = test_outs.id::text
          AND events.correct_answers + events.incorrect_answers > 0)) AS "chapterTest",
      EXISTS (SELECT 1 FROM study_goals WHERE kind = 'language') AS "languageGoal",
      EXISTS (SELECT 1 FROM language_conversations WHERE user_id = ${userId}::uuid
        AND status = 'completed' AND spoken_seconds > 0) AS "call",
      EXISTS (SELECT 1 FROM events WHERE lesson_kind = 'pronunciationReview') AS "pronunciation",
      EXISTS (SELECT 1 FROM study_goals WHERE kind = 'language'
        AND jsonb_typeof(details->'levelTest'->'lastResult') = 'object') AS "levelTest",
      EXISTS (SELECT 1 FROM study_goals WHERE kind = 'exam') AS "examGoal",
      EXISTS (SELECT 1 FROM edits
        WHERE payload->'operations' @> '[{"kind": "focusAreas"}]'::jsonb) AS "focus",
      (
        EXISTS (SELECT 1 FROM mock_exams WHERE user_id = ${userId}::uuid AND ${handedInSql})
        OR EXISTS (SELECT 1 FROM events WHERE kind = 'mock')
      ) AS "mock",
      EXISTS (SELECT 1 FROM finished_blocks WHERE kind = 'produce') AS "essay"`,
    {
      askBuddy: BOOLEAN,
      call: BOOLEAN,
      challenge: BOOLEAN,
      chapterTest: BOOLEAN,
      courseGoal: BOOLEAN,
      editPlan: BOOLEAN,
      essay: BOOLEAN,
      examGoal: BOOLEAN,
      explain: BOOLEAN,
      focus: BOOLEAN,
      goal: BOOLEAN,
      languageGoal: BOOLEAN,
      lesson: BOOLEAN,
      levelTest: BOOLEAN,
      mindMap: BOOLEAN,
      mistakes: BOOLEAN,
      mock: BOOLEAN,
      pathPractice: BOOLEAN,
      personalize: BOOLEAN,
      placement: BOOLEAN,
      plan: BOOLEAN,
      pronunciation: BOOLEAN,
      review: BOOLEAN,
      saveLesson: BOOLEAN,
      upload: BOOLEAN,
    },
    client,
  );

  if (!row) {
    throw new Error("The onboarding step facts returned no row");
  }

  return ONBOARDING_STEP_KEYS.filter((key) => row[key]);
}
