import { type Filter, sql } from "@zoonk/db";

/**
 * Whether somebody still works there: from midnight after their last day, on the company's own calendar, they don't,
 * whether or not our job ended their stay.
 *
 * Every door puts it on each filter that asks for `leftOn: { isNull: true }`, so nobody has to remember it. A read
 * with no door spreads this in.
 */
export const stillHere = () =>
  ({
    RAW: (row) => sql`(${row.leavesOn} IS NULL OR ${row.leavesOn} >= (
      ${new Date().toISOString()}::timestamptz AT TIME ZONE (
        SELECT c.time_zone FROM teams_companies c WHERE c.organization_id = ${row.organizationId}))::date)`,
    leftOn: { isNull: true },
  }) satisfies Filter<"teamsPeople">;
