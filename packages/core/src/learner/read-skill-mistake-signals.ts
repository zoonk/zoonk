import "server-only";
import {
  AttemptEvidence,
  MistakeCause,
  type TransactionClient,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { SECOND_TAKE_IDENTITY_PATTERN } from "../library/second-takes/second-take-identity";
import { CAPSULE_LEDGER_KIND } from "../milestones/award-milestones";
import {
  type SkillMistakeSignal,
  type SkillSignalAttempt,
  type SkillTeachingHistory,
  TEACHING_MISS_CAUSES,
  getSkillMistakeSignal,
  getSkillSignalWindowStart,
} from "./skill-mistake-signal";

/** Pass authorized candidate skills. The transaction can see changes made while opening the day. */
export async function readSkillMistakeSignals({
  db = prisma,
  now,
  skillIds,
  userId,
}: {
  db?: TransactionClient;
  now: Date;
  skillIds: readonly string[];
  userId: string;
}): Promise<Map<string, SkillMistakeSignal>> {
  if (skillIds.length === 0) {
    return new Map();
  }

  const rows = await queryRows(
    sql`
    WITH candidates AS (
      SELECT DISTINCT unnest(${[...skillIds]}::uuid[]) AS skill_id
    ), completed_lessons AS (
      SELECT lesson.id, lesson.identity_key, event.kind, event.ended_at,
        block.payload->>'returning' AS returning, block.payload->'skillIds' AS block_skill_ids
      FROM learning_events event
      JOIN library_lessons lesson ON lesson.id = CASE
        WHEN pg_input_is_valid(event.content_ids->>'lessonId', 'uuid')
        THEN (event.content_ids->>'lessonId')::uuid
      END
      LEFT JOIN study_session_blocks block ON block.id = CASE
        WHEN pg_input_is_valid(event.content_ids->>'studySessionBlockId', 'uuid')
        THEN (event.content_ids->>'studySessionBlockId')::uuid
      END
      WHERE event.user_id = ${userId}::uuid
        AND event.kind IN ('lesson', 'review')
        AND event.ended_at <= ${now}
        AND event.lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND}
    ), history AS (
      SELECT candidate.skill_id,
        MIN(lesson.ended_at) FILTER (WHERE lesson.identity_key !~ ${SECOND_TAKE_IDENTITY_PATTERN}) AS first_at,
        MAX(lesson.ended_at) FILTER (
          WHERE (lesson.kind = 'review' OR lesson.returning IN ('asked', 'missed'))
            AND lesson.identity_key !~ ${SECOND_TAKE_IDENTITY_PATTERN}
        ) AS replayed_at,
        MAX(lesson.ended_at) FILTER (
          WHERE lesson.identity_key ~ ${SECOND_TAKE_IDENTITY_PATTERN}
            OR (lesson.returning = 'anotherWay' AND lesson.block_skill_ids ? candidate.skill_id::text)
        ) AS second_take_at
      FROM candidates candidate
      JOIN lesson_skills link USING (skill_id)
      JOIN completed_lessons lesson ON lesson.id = link.lesson_id
      GROUP BY candidate.skill_id
    ), boundaries AS (
      SELECT candidate.skill_id, history.replayed_at, history.second_take_at,
        COALESCE(memory.helped_at, GREATEST(history.replayed_at, history.second_take_at), history.first_at) AS helped_at
      FROM candidates candidate
      LEFT JOIN history USING (skill_id)
      LEFT JOIN learner_skills memory ON memory.user_id = ${userId}::uuid AND memory.skill_id = candidate.skill_id
    ), recent_attempts AS MATERIALIZED (
      SELECT id, skill_id, answered_at, cause, evidence, is_correct, item_id, local_date, mock_exam_id, step_id
      FROM attempts
      WHERE user_id = ${userId}::uuid
        AND answered_at >= ${getSkillSignalWindowStart(now)}
        AND answered_at <= ${now}
        AND evidence IS NOT NULL
        AND ((is_correct AND evidence = 'independent') OR
          (NOT is_correct AND cause = ANY(${TEACHING_MISS_CAUSES}::"MistakeCause"[])))
    )
    SELECT boundary.skill_id AS "skillId", boundary.helped_at AS "helpedAt",
      boundary.replayed_at AS "replayedAt", boundary.second_take_at AS "secondTakeAt",
      attempt.id, attempt.answered_at AS "answeredAt", attempt.cause, attempt.evidence,
      attempt.is_correct AS "isCorrect", attempt.item_id AS "itemId", attempt.local_date AS "localDate",
      attempt.mock_exam_id AS "mockExamId", attempt.step_id AS "stepId"
    FROM boundaries boundary
    LEFT JOIN recent_attempts attempt ON attempt.skill_id = boundary.skill_id
      AND (boundary.helped_at IS NULL OR attempt.answered_at > boundary.helped_at)
  `,
    {
      answeredAt: { codecId: "pg/timestamp-date@1", nullable: true },
      cause: { codecId: "pg/text@1", nullable: true },
      evidence: { codecId: "pg/text@1", nullable: true },
      helpedAt: { codecId: "pg/timestamp-date@1", nullable: true },
      id: { codecId: "pg/text@1", nullable: true },
      isCorrect: { codecId: "pg/bool@1", nullable: true },
      itemId: { codecId: "pg/text@1", nullable: true },
      localDate: { codecId: "zoonk/day@1", nullable: true },
      mockExamId: { codecId: "pg/text@1", nullable: true },
      replayedAt: { codecId: "pg/timestamp-date@1", nullable: true },
      secondTakeAt: { codecId: "pg/timestamp-date@1", nullable: true },
      skillId: "pg/text@1",
      stepId: { codecId: "pg/text@1", nullable: true },
    },
    db,
  );

  const grouped = new Map<
    string,
    { attempts: SkillSignalAttempt[]; history: SkillTeachingHistory }
  >();

  for (const row of rows) {
    const {
      answeredAt,
      helpedAt,
      id,
      isCorrect,
      itemId,
      localDate,
      mockExamId,
      replayedAt,
      secondTakeAt,
      skillId,
      stepId,
    } = row;

    const group = grouped.get(skillId) ?? {
      attempts: [],
      history: { helpedAt, replayedAt, secondTakeAt },
    };

    // A skill with no recent answer still has a row, without an attempt.
    if (id !== null && answeredAt !== null && isCorrect !== null && localDate !== null) {
      group.attempts.push({
        answeredAt,
        cause: Object.values(MistakeCause).find((cause) => cause === row.cause) ?? null,
        evidence:
          Object.values(AttemptEvidence).find((evidence) => evidence === row.evidence) ?? null,
        id,
        isCorrect,
        itemId,
        localDate,
        mockExamId,
        stepId,
      });
    }

    grouped.set(skillId, group);
  }

  return new Map(
    [...grouped].map(([skillId, group]) => [skillId, getSkillMistakeSignal({ ...group, now })]),
  );
}
