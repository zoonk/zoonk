import {
  registeredAnalyticsUserSql,
  registeredAnalyticsUserWhere,
} from "@/data/stats/_utils/analytics-user-filter";
import "server-only";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { lessonRunSql } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type LearnerMilestoneKind } from "@/lib/learner-milestone-filters";
import { type Sql, countRows, prisma, queryRows, sql } from "@zoonk/db";

type LearnerMilestoneUserRow = {
  completedLessons: bigint;
  createdAt: Date;
  email: string;
  id: string;
  lastLearningDate: Date;
  learningDays: bigint;
  name: string;
  totalBrainPower: bigint;
  username: string | null;
};

type LearnerMilestoneQueryParts = { havingFilter: Sql; primaryOrder: Sql };

const completedLessonsSql = sql`SUM(days.lessons_completed)`;
const learningDaysSql = sql`COUNT(*)`;

export type LearnerMilestoneUser = {
  completedLessons: number;
  createdAt: Date;
  email: string;
  id: string;
  lastLearningDate: Date;
  learningDays: number;
  name: string;
  totalBrainPower: number;
  username: string | null;
};

export async function getLearnerMilestoneSummary(
  completedLessonsThreshold: number,
  learningDaysThreshold: number,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [completedLessonsUsers, learningDaysUsers, totalUsers, lessonsPerLearner] =
    await Promise.all([
      countUsersByLearnerMilestone({
        queryParts: getLearnerMilestoneQueryParts({
          kind: "completedLessons",
          threshold: completedLessonsThreshold,
        }),
      }),
      countUsersByLearnerMilestone({
        queryParts: getLearnerMilestoneQueryParts({
          kind: "learningDays",
          threshold: learningDaysThreshold,
        }),
      }),
      countRows(prisma.orm.public.User.where(registeredAnalyticsUserWhere)),
      getLessonsPerLearner(),
    ]);

  return { completedLessonsUsers, learningDaysUsers, lessonsPerLearner, totalUsers };
}

export async function listLearnerMilestoneUsers(
  kind: LearnerMilestoneKind,
  threshold: number,
  limit: number,
  offset: number,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const queryParts = getLearnerMilestoneQueryParts({ kind, threshold });

  const [rows, total] = await Promise.all([
    listUsersByLearnerMilestone({ limit, offset, queryParts }),
    countUsersByLearnerMilestone({ queryParts }),
  ]);

  const users = rows.map((row) => serializeLearnerMilestoneUser({ row }));

  return { total, users };
}

/**
 * Raw SQL can't parameterize aggregate expressions or order columns, so the supported rules are
 * whitelisted.
 */
function getLearnerMilestoneQueryParts({
  kind,
  threshold,
}: {
  kind: LearnerMilestoneKind;
  threshold: number;
}): LearnerMilestoneQueryParts {
  if (kind === "learningDays") {
    return {
      havingFilter: sql`${learningDaysSql} >= ${threshold}`,
      primaryOrder: sql`learner_progress.learning_days DESC, learner_progress.completed_lessons DESC`,
    };
  }

  return {
    havingFilter: sql`${completedLessonsSql} >= ${threshold}`,
    primaryOrder: sql`learner_progress.completed_lessons DESC, learner_progress.learning_days DESC`,
  };
}

/** Lessons completed, all time, over the learners who completed at least one. */
async function getLessonsPerLearner() {
  const [totals] = await queryRows(
    sql`
    SELECT
      COUNT(*) AS lessons,
      COUNT(DISTINCT learning_events.user_id) AS learners
    FROM learning_events
    JOIN users ON users.id = learning_events.user_id
    WHERE ${registeredAnalyticsUserSql} AND ${lessonRunSql} AND learning_events.ended_at IS NOT NULL
  `,
    { learners: "pg/int8@1", lessons: "pg/int8@1" },
  );

  const learners = Number(totals?.learners ?? 0);

  return learners === 0 ? null : Number(totals?.lessons ?? 0) / learners;
}

async function countUsersByLearnerMilestone({
  queryParts,
}: {
  queryParts: LearnerMilestoneQueryParts;
}) {
  const [row] = await queryRows(
    sql`
    SELECT COUNT(*) AS count
    FROM (
      SELECT user_id
      FROM (${getLearnerActivityDaysSql()}) days
      JOIN users ON users.id = days.user_id
      WHERE ${registeredAnalyticsUserSql}
      GROUP BY user_id
      HAVING ${queryParts.havingFilter}
    ) qualifying_users
  `,
    { count: "pg/int8@1" },
  );

  return Number(row?.count ?? 0);
}

async function listUsersByLearnerMilestone({
  limit,
  offset,
  queryParts,
}: {
  limit: number;
  offset: number;
  queryParts: LearnerMilestoneQueryParts;
}) {
  return queryRows(
    sql`
    SELECT
      users.id,
      users.name,
      users.email,
      users.username,
      users.created_at AS "createdAt",
      COALESCE(user_progress.total_brain_power, 0)::bigint AS "totalBrainPower",
      learner_progress.completed_lessons AS "completedLessons",
      learner_progress.learning_days AS "learningDays",
      learner_progress.last_learning_date AS "lastLearningDate"
    FROM (
      SELECT
        user_id,
        ${completedLessonsSql} AS completed_lessons,
        ${learningDaysSql} AS learning_days,
        MAX(days.activity_date) AS last_learning_date
      FROM (${getLearnerActivityDaysSql()}) days
      JOIN users ON users.id = days.user_id
      WHERE ${registeredAnalyticsUserSql}
      GROUP BY user_id
      HAVING ${queryParts.havingFilter}
    ) learner_progress
    JOIN users ON users.id = learner_progress.user_id
    LEFT JOIN user_progress ON user_progress.user_id = users.id
    ORDER BY
      ${queryParts.primaryOrder},
      learner_progress.last_learning_date DESC,
      users.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset}
  `,
    {
      completedLessons: "pg/int8@1",
      createdAt: "pg/timestamp-date@1",
      email: "pg/text@1",
      id: "pg/text@1",
      lastLearningDate: "zoonk/day@1",
      learningDays: "pg/int8@1",
      name: "pg/text@1",
      totalBrainPower: "pg/int8@1",
      username: { codecId: "pg/text@1", nullable: true },
    },
  );
}

/** Raw SQL returns bigint values for counts and Brain Power. */
function serializeLearnerMilestoneUser({
  row,
}: {
  row: LearnerMilestoneUserRow;
}): LearnerMilestoneUser {
  return {
    completedLessons: Number(row.completedLessons),
    createdAt: row.createdAt,
    email: row.email,
    id: row.id,
    lastLearningDate: row.lastLearningDate,
    learningDays: Number(row.learningDays),
    name: row.name,
    totalBrainPower: Number(row.totalBrainPower),
    username: row.username,
  };
}
