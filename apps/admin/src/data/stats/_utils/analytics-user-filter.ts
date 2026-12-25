import { type Filter, sql } from "@zoonk/db";

export const trackedAnalyticsUserWhere = { analyticsDisabled: false } satisfies Filter<"users">;
export const trackedAnalyticsUserRelationWhere = { user: trackedAnalyticsUserWhere } as const;
export const trackedAnalyticsUserSql = sql`users.analytics_disabled = FALSE`;

export const registeredAnalyticsUserWhere = {
  ...trackedAnalyticsUserWhere,
  isAnonymous: false,
} satisfies Filter<"users">;
export const registeredAnalyticsUserRelationWhere = {
  user: registeredAnalyticsUserWhere,
} satisfies Filter<"learningEvents">;
export const registeredAnalyticsUserSql = sql`${trackedAnalyticsUserSql} AND users.is_anonymous = FALSE`;
