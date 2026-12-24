import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { ABANDONED_ANSWER_MS } from "@zoonk/core/lesson-questions/answer-status";
import { type Sql, executeSql, queryRows, sql } from "@zoonk/db";

export const STUCK_RUNNING_MINUTES = 60;

export const LATEST_FAILURES_PER_WORKFLOW = 50;

export const GENERATION_WORKFLOWS = [
  "lessonContent",
  "lessonSpec",
  "chapterOutline",
  "courseOutline",
  "lessonQuestion",
] as const;

export type GenerationWorkflow = (typeof GENERATION_WORKFLOWS)[number];

export type GenerationFailure = {
  id: string;
  label: string;
  parentId: string | null;
  /** The attempt that failed, which a dismissal names so a later failure shows again. */
  run: string;
  status: "failed" | "running";
  updatedAt: Date;
  workflow: GenerationWorkflow;
};

/** Workflows write `updated_at` through Prisma in UTC, so every cutoff is UTC too. */
const NOW_UTC = sql`(NOW() AT TIME ZONE 'UTC')`;

type FailureSource = { failed: Sql; label: Sql; parentId: Sql; run: Sql; stuck: Sql; table: Sql };

/**
 * Where each kind of AI work is stored, and when it had failed or got stuck as of `at`. A buddy
 * answer has no stuck state: one still running past its deadline was cut off with its function,
 * and learners already see it as failed.
 */
function failureSources(at: Sql): Record<GenerationWorkflow, FailureSource> {
  const stuckBefore = sql`${at} - make_interval(mins => ${STUCK_RUNNING_MINUTES}::int)`;
  const abandonedBefore = sql`${at} - make_interval(secs => ${ABANDONED_ANSWER_MS / 1000}::double precision)`;

  return {
    chapterOutline: {
      failed: sql`outline_status = 'failed'`,
      label: sql`title`,
      parentId: sql`home_course_id`,
      run: sql`COALESCE(outline_run_id, '')`,
      stuck: sql`(outline_status = 'running' AND updated_at < ${stuckBefore})`,
      table: sql`library_chapters`,
    },
    courseOutline: {
      failed: sql`outline_status = 'failed'`,
      label: sql`title`,
      parentId: sql`NULL::uuid`,
      run: sql`COALESCE(outline_run_id, '')`,
      stuck: sql`(outline_status = 'running' AND updated_at < ${stuckBefore})`,
      table: sql`courses`,
    },
    lessonContent: {
      failed: sql`(content_status = 'failed' AND set_aside_at IS NULL)`,
      label: sql`title`,
      parentId: sql`NULL::uuid`,
      run: sql`COALESCE(content_run_id, '')`,
      stuck: sql`(content_status = 'running' AND updated_at < ${stuckBefore})`,
      table: sql`library_lessons`,
    },
    lessonQuestion: {
      failed: sql`(status = 'failed' OR (status = 'running' AND updated_at < ${abandonedBefore}))`,
      label: sql`question`,
      parentId: sql`NULL::uuid`,
      run: sql`generation_revision::text`,
      stuck: sql`FALSE`,
      table: sql`lesson_questions`,
    },
    lessonSpec: {
      failed: sql`spec_status = 'failed'`,
      label: sql`title`,
      parentId: sql`NULL::uuid`,
      run: sql`COALESCE(spec_run_id, '')`,
      stuck: sql`(spec_status = 'running' AND updated_at < ${stuckBefore})`,
      table: sql`library_lessons`,
    },
  };
}

const CURRENT_SOURCES = failureSources(NOW_UTC);

/**
 * What had failed or got stuck in this kind and nobody dismissed yet: now, or as of `shownAt` when
 * staff dismiss a list they saw, so a run that failed or crossed its threshold since stays.
 */
function openFailureSql({
  shownAt,
  workflow,
}: {
  shownAt?: Sql;
  workflow: GenerationWorkflow;
}): Sql {
  const source = shownAt ? failureSources(shownAt)[workflow] : CURRENT_SOURCES[workflow];
  const seen = shownAt ? sql`AND updated_at <= ${shownAt}` : sql``;

  return sql`(${source.failed} OR ${source.stuck}) ${seen} AND NOT EXISTS (
    SELECT 1 FROM ai_failure_dismissals dismissal
    WHERE dismissal.workflow = ${workflow}::text
      AND dismissal.target_id = ${source.table}.id
      AND dismissal.run = ${source.run}
  )`;
}

function unionAll(queries: Sql[]): Sql {
  return queries.reduce((all, query) => sql`${all} UNION ALL ${query}`);
}

function countFailures() {
  return queryRows(
    unionAll(
      GENERATION_WORKFLOWS.map((workflow) => {
        const source = CURRENT_SOURCES[workflow];

        return sql`SELECT ${workflow}::text AS workflow,
          COUNT(*) FILTER (WHERE ${source.failed}) AS failed,
          COUNT(*) FILTER (WHERE NOT (${source.failed})) AS stuck
        FROM ${source.table}
        WHERE ${openFailureSql({ workflow })}`;
      }),
    ),
    { failed: "pg/int8@1", stuck: "pg/int8@1", workflow: "pg/text@1" },
  );
}

function listLatestFailures() {
  return queryRows(
    unionAll(
      GENERATION_WORKFLOWS.map((workflow) => {
        const source = CURRENT_SOURCES[workflow];

        return sql`(SELECT ${workflow}::text AS workflow, id, ${source.label} AS label,
          ${source.parentId} AS "parentId", ${source.run} AS run,
          CASE WHEN ${source.failed} THEN 'failed' ELSE 'running' END AS status,
          updated_at AS "updatedAt"
        FROM ${source.table}
        WHERE ${openFailureSql({ workflow })}
        ORDER BY updated_at DESC LIMIT ${LATEST_FAILURES_PER_WORKFLOW})`;
      }),
    ),
    {
      id: "pg/text@1",
      label: "pg/text@1",
      parentId: { codecId: "pg/text@1", nullable: true },
      run: "pg/text@1",
      status: "pg/text@1",
      updatedAt: "pg/timestamp-date@1",
      workflow: "pg/text@1",
    },
  );
}

type FailureDismissal =
  | { attempt: { run: string; targetId: string; workflow: GenerationWorkflow } }
  /** Everything open in these kinds that was already failing when staff saw the list. */
  | { shownAt: Date; workflows: readonly GenerationWorkflow[] };

/**
 * The server reads what is still failing, so an attempt that already finished, or a newer one that
 * staff haven't seen, stays.
 */
// oxlint-disable-next-line zoonk/admin-read -- A write, which its action checks for staff.
export async function dismissGenerationFailures(dismissal: FailureDismissal): Promise<void> {
  const workflows = "attempt" in dismissal ? [dismissal.attempt.workflow] : dismissal.workflows;

  const shownAt =
    "attempt" in dismissal
      ? undefined
      : sql`(${dismissal.shownAt.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;

  await Promise.all(
    workflows.map((workflow) => {
      const source = CURRENT_SOURCES[workflow];

      const attempt =
        "attempt" in dismissal
          ? sql`AND id = ${dismissal.attempt.targetId}::uuid AND ${source.run} = ${dismissal.attempt.run}`
          : sql``;

      return executeSql(sql`
        INSERT INTO ai_failure_dismissals (workflow, target_id, run, dismissed_at)
        SELECT ${workflow}::text, id, ${source.run}, ${NOW_UTC}
        FROM ${source.table}
        WHERE ${openFailureSql({ shownAt, workflow })} ${attempt}
        ON CONFLICT DO NOTHING
      `);
    }),
  );
}

export async function countGenerationFailures() {
  "use cache: private";
  await requireAdminRouteAccess();

  const counts = await countFailures();

  return GENERATION_WORKFLOWS.flatMap((workflow) =>
    counts
      .filter((row) => row.workflow === workflow)
      .map((row) => ({ failed: Number(row.failed), stuck: Number(row.stuck), workflow })),
  );
}

export async function getGenerationFailures() {
  "use cache: private";
  await requireAdminRouteAccess();

  const [counts, latest] = await Promise.all([countGenerationFailures(), listLatestFailures()]);

  const failures = GENERATION_WORKFLOWS.flatMap((workflow) =>
    latest
      .filter((row) => row.workflow === workflow)
      .map((row): GenerationFailure => ({
        ...row,
        status: row.status === "failed" ? "failed" : "running",
        workflow,
      })),
  );

  return {
    counts,
    latest: failures.toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
  };
}
