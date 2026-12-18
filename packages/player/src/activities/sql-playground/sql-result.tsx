"use client";

import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { cn } from "@zoonk/ui/lib/utils";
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

export function SqlResult({
  expected,
  focusedRow,
  isStale,
  result,
  status,
}: {
  focusedRow?: number;
  expected: ExpectedRows | null;
  isStale: boolean;
  result: QueryResult;
  status: string | null;
}) {
  const t = useExtracted();

  const rowStates = expected
    ? compareRows({
        actual: result.rows,
        expected: expected.rows,
        orderMatters: expected.orderMatters,
      }).actualMatched.map((matched) => (matched ? ("right" as const) : ("extra" as const)))
    : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className={cn("flex flex-col gap-1.5", isStale && "opacity-60")}>
        <ActivityCanvasLabel className="font-medium" role="status">
          {status ??
            (result.columns.length === 0
              ? t("The query ran but didn’t return a table. Use SELECT to get rows.")
              : t(
                  "{count, plural, =0 {Your result has no rows} one {Your result: # row} other {Your result: # rows}}",
                  { count: result.rows.length },
                ))}
        </ActivityCanvasLabel>

        {result.columns.length > 0 && (
          <SqlRowsTable
            caption={t("Your result")}
            focusedRow={focusedRow}
            columns={result.columns}
            rowStates={rowStates}
            rows={result.rows}
          />
        )}
      </div>

      {isStale && (
        <p className="text-muted-foreground text-xs">
          {t("You changed the query. Run it again to see the new result.")}
        </p>
      )}
    </div>
  );
}
