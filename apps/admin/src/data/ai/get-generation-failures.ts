import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { ABANDONED_ANSWER_MS } from "@zoonk/core/lesson-questions/answer-status";
import { prisma, sql } from "@zoonk/db";

export const STUCK_RUNNING_MINUTES = 60;

export const LATEST_FAILURES_PER_WORKFLOW = 50;

export type GenerationWorkflow =
  | "lessonContent"
  | "lessonSpec"
  | "chapterOutline"
  | "courseOutline"
  | "lessonQuestion";

type WorkflowCountRow = { failed: bigint; stuck: bigint; workflow: GenerationWorkflow };

export type GenerationFailure = {
  id: string;
  label: string;
  parentId: string | null;
  status: "failed" | "running";
  updatedAt: Date;
  workflow: GenerationWorkflow;
};

/** Workflows write `updated_at` through Prisma in UTC, so the cutoff is UTC too. */
const stuckBeforeSql = sql`(NOW() AT TIME ZONE 'UTC') - make_interval(mins => ${STUCK_RUNNING_MINUTES}::int)`;
const failedLessonContentSql = sql`content_status = 'failed' AND set_aside_at IS NULL`;

/**
 * A buddy answer has no stuck state: one still running past its deadline was cut off with its
 * function, and learners already see it as failed.
 */
const failedLessonQuestionSql = sql`(status = 'failed' OR (status = 'running' AND updated_at < (NOW() AT TIME ZONE 'UTC') - make_interval(secs => ${ABANDONED_ANSWER_MS / 1000}::double precision)))`;

function countFailures() {
  return prisma.$queryRaw<WorkflowCountRow[]>`
    SELECT 1 AS position, 'lessonContent' AS workflow,
      COUNT(*) FILTER (WHERE ${failedLessonContentSql}) AS failed,
      COUNT(*) FILTER (WHERE content_status = 'running' AND updated_at < ${stuckBeforeSql}) AS stuck
    FROM library_lessons
    UNION ALL SELECT 2, 'lessonSpec',
      COUNT(*) FILTER (WHERE spec_status = 'failed'),
      COUNT(*) FILTER (WHERE spec_status = 'running' AND updated_at < ${stuckBeforeSql})
    FROM library_lessons
    UNION ALL SELECT 3, 'chapterOutline',
      COUNT(*) FILTER (WHERE outline_status = 'failed'),
      COUNT(*) FILTER (WHERE outline_status = 'running' AND updated_at < ${stuckBeforeSql})
    FROM library_chapters
    UNION ALL SELECT 4, 'courseOutline',
      COUNT(*) FILTER (WHERE outline_status = 'failed'),
      COUNT(*) FILTER (WHERE outline_status = 'running' AND updated_at < ${stuckBeforeSql})
    FROM courses
    UNION ALL SELECT 5, 'lessonQuestion',
      COUNT(*) FILTER (WHERE ${failedLessonQuestionSql}),
      0
    FROM lesson_questions
    ORDER BY position
  `;
}

function listLatestFailures() {
  const limit = LATEST_FAILURES_PER_WORKFLOW;

  return prisma.$queryRaw<GenerationFailure[]>`
    (SELECT 'lessonContent' AS workflow, id, title AS label, NULL::uuid AS "parentId",
      content_status::text AS status, updated_at AS "updatedAt"
    FROM library_lessons
    WHERE (${failedLessonContentSql}) OR (content_status = 'running' AND updated_at < ${stuckBeforeSql})
    ORDER BY updated_at DESC LIMIT ${limit})
    UNION ALL (SELECT 'lessonSpec', id, title, NULL::uuid, spec_status::text, updated_at
    FROM library_lessons
    WHERE spec_status = 'failed' OR (spec_status = 'running' AND updated_at < ${stuckBeforeSql})
    ORDER BY updated_at DESC LIMIT ${limit})
    UNION ALL (SELECT 'chapterOutline', id, title, home_course_id, outline_status::text, updated_at
    FROM library_chapters
    WHERE outline_status = 'failed' OR (outline_status = 'running' AND updated_at < ${stuckBeforeSql})
    ORDER BY updated_at DESC LIMIT ${limit})
    UNION ALL (SELECT 'courseOutline', id, title, NULL::uuid, outline_status::text, updated_at
    FROM courses
    WHERE outline_status = 'failed' OR (outline_status = 'running' AND updated_at < ${stuckBeforeSql})
    ORDER BY updated_at DESC LIMIT ${limit})
    UNION ALL (SELECT 'lessonQuestion', id, question, NULL::uuid, 'failed', updated_at
    FROM lesson_questions
    WHERE ${failedLessonQuestionSql}
    ORDER BY updated_at DESC LIMIT ${limit})
  `;
}

export const countGenerationFailures = cacheAdminData(async () => {
  const counts = await countFailures();

  return counts.map((row) => ({
    failed: Number(row.failed),
    stuck: Number(row.stuck),
    workflow: row.workflow,
  }));
});

export const getGenerationFailures = cacheAdminData(async () => {
  const [counts, latest] = await Promise.all([countGenerationFailures(), listLatestFailures()]);

  return {
    counts,
    latest: latest.toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
  };
});
