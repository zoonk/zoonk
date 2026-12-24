import { type Filter, sql } from "@zoonk/db";

export const trackedAnalyticsUserWhere = { analyticsDisabled: false } as const;

/** Any model whose rows belong to one learner. */
type LearnerRow = Pick<Parameters<Filter<"Goal">>[0], "user">;

export const trackedAnalyticsUserRelationWhere = (row: LearnerRow) =>
  row.user.some(trackedAnalyticsUserWhere);

export const trackedAnalyticsUserSql = sql`users.analytics_disabled = FALSE`;

export const registeredAnalyticsUserWhere = {
  ...trackedAnalyticsUserWhere,
  isAnonymous: false,
} as const;

export const registeredAnalyticsUserRelationWhere = (row: LearnerRow) =>
  row.user.some(registeredAnalyticsUserWhere);

export const registeredAnalyticsUserSql = sql`${trackedAnalyticsUserSql} AND users.is_anonymous = FALSE`;
