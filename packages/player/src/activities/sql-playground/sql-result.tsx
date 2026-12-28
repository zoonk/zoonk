"use client";

import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { useExtracted } from "next-intl";
import { ActivityCanvasLabel } from "../_components/activity-canvas";
import { type QueryResult } from "../_sandbox/run-query";
import { compareRows } from "./sql-rows";
import { SqlRowsTable } from "./sql-table";

type ExpectedRows = Extract<ActivityExpectedAnswer, { kind: "rows" }>;

export function ExpectedSqlResult({
  expected,
  found,
}: {
  expected: ExpectedRows;
  found?: readonly boolean[];
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-1.5">
      <ActivityCanvasLabel className="font-medium">
        {expected.orderMatters ? t("Expected result, in this order") : t("Expected result")}
      </ActivityCanvasLabel>
      <SqlRowsTable
        caption={t("Expected result")}
        columns={expected.columns}
        rowStates={found?.map((present) => (present ? "plain" : "missing"))}
        rows={expected.rows}
      />
    </div>
  );
}

/** What came back. After a try, the rows that shouldn't have are marked, and what's missing is left unsaid. */
export function SqlResult({
  expected,
  result,
}: {
  expected: ExpectedRows | null;
  result: QueryResult;
}) {
  const t = useExtracted();

  const matches = expected && compareRows({ actual: result, expected })?.actualMatched;
  const rowStates = matches?.map((matched) => (matched ? ("plain" as const) : ("extra" as const)));

  return (
    <div className="flex flex-col gap-1.5" data-bar-anchor="" role="status">
      <ActivityCanvasLabel className="font-medium">
        {result.columns.length === 0
          ? t("The query ran but didn’t return a table. Use SELECT to get rows.")
          : t(
              "{count, plural, =0 {Your result has no rows} one {Your result: # row} other {Your result: # rows}}",
              { count: result.rows.length },
            )}
      </ActivityCanvasLabel>

      {result.columns.length > 0 && (
        <SqlRowsTable
          caption={t("Your result")}
          columns={result.columns}
          rowStates={rowStates}
          rows={result.rows}
        />
      )}
    </div>
  );
}
