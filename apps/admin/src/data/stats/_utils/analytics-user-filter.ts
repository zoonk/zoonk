import { sql } from "@zoonk/db";

export const trackedAnalyticsUserWhere = { analyticsDisabled: false } as const;
export const trackedAnalyticsUserRelationWhere = { user: trackedAnalyticsUserWhere } as const;
export const trackedAnalyticsUserSql = sql`users.analytics_disabled = FALSE`;

export const registeredAnalyticsUserWhere = {
  ...trackedAnalyticsUserWhere,
  isAnonymous: false,
} as const;
export const registeredAnalyticsUserRelationWhere = { user: registeredAnalyticsUserWhere } as const;
export const registeredAnalyticsUserSql = sql`${trackedAnalyticsUserSql} AND users.is_anonymous = FALSE`;
