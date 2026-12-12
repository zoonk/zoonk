import { type Sql, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export function getStatsDateBucketSql({ date, period }: { date: Sql; period: HistoryPeriod }): Sql {
  if (period === "all") {
    return sql`DATE_TRUNC('year', ${date})::date`;
  }

  if (period === "year") {
    return sql`DATE_TRUNC('month', ${date})::date`;
  }

  return sql`${date}::date`;
}

/** A timestamp column's wall-clock time in a zone; the columns hold UTC without one. */
export function getZonedTimestampSql({ column, timeZone }: { column: Sql; timeZone: string }): Sql {
  return sql`(${column} AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})`;
}

/**
 * The bucket a timestamp falls in by the staff zone's calendar. It carries the zone as a parameter,
 * which Postgres won't match between SELECT and GROUP BY, so queries group and order by position.
 */
export function getStatsTimestampBucketSql({
  column,
  period,
  timeZone,
}: {
  column: Sql;
  period: HistoryPeriod;
  timeZone: string;
}): Sql {
  return getStatsDateBucketSql({ date: getZonedTimestampSql({ column, timeZone }), period });
}
