"use client";

import { type ActivityCell } from "@zoonk/core/library/activities/activity-expected-answer";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { getNumberFormatter } from "@zoonk/utils/localized-number";
import { Table2 } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";

type RowState = "extra" | "missing" | "plain" | "right";

/** SQL's own word, never translated. */
const NULL_TEXT = "NULL";

const MAX_FRACTION_DIGITS = 20;

function columnFormat(
  rows: readonly (readonly ActivityCell[])[],
  position: number,
  locale: string,
) {
  const values = rows.map((row) => row[position]).filter((value) => value !== null);

  const plain = getNumberFormatter(locale, {
    maximumFractionDigits: MAX_FRACTION_DIGITS,
    useGrouping: false,
  });

  if (values.length === 0 || !values.every((value) => typeof value === "number")) {
    return { number: plain, numeric: false };
  }

  const digits = Math.max(
    ...values.map(
      (value) =>
        plain.formatToParts(value).find((part) => part.type === "fraction")?.value.length ?? 0,
    ),
  );

  return {
    number: getNumberFormatter(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
      useGrouping: false,
    }),
    numeric: true,
  };
}

function Cell({ value, format }: { value: ActivityCell; format: Intl.NumberFormat | null }) {
  if (value === null) {
    return <span className="text-muted-foreground italic">{NULL_TEXT}</span>;
  }

  return typeof value === "number" && format ? format.format(value) : value;
}

function SqlRow({
  row,
  state,
  formats,
}: {
  row: readonly ActivityCell[];
  state: RowState;
  formats: ReturnType<typeof columnFormat>[];
}) {
  const t = useExtracted();
  const cells = keyedByPosition(row, (value) => String(value));

  return (
    <tr
      className={cn(
        "border-t",
        state === "extra" && "bg-destructive/10",
        state === "missing" && "bg-success/10",
      )}
    >
      {cells.map(({ item, key }, position) => (
        <td
          className={cn(
            "px-3.5 py-2 whitespace-nowrap",
            formats[position]?.numeric && "text-right tabular-nums",
          )}
          key={key}
        >
          <Cell value={item} format={formats[position]?.number ?? null} />
          {position === cells.length - 1 && state === "extra" && (
            <span className="sr-only">{`, ${t("not expected")}`}</span>
          )}
          {position === cells.length - 1 && state === "missing" && (
            <span className="sr-only">{`, ${t("missing from your result")}`}</span>
          )}
        </td>
      ))}
    </tr>
  );
}

export function SqlRowsTable({
  caption,
  className,
  columns,
  rowStates,
  rows,
}: {
  caption: string;
  className?: string;
  columns: readonly string[];
  rowStates?: readonly RowState[];
  rows: readonly (readonly ActivityCell[])[];
}) {
  const locale = useAppLocale();
  const formats = columns.map((_, position) => columnFormat(rows, position, locale));

  return (
    <div className={cn(ACTIVITY_BOX_CLASS, "overflow-hidden", className)}>
      <SidewaysScroll label={caption}>
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted/60 text-muted-foreground font-mono text-xs">
            <tr>
              {keyedByPosition(columns, (column) => column).map(({ item, key }, position) => (
                <th
                  className={cn(
                    "px-3.5 py-1.5 text-left font-normal whitespace-nowrap",
                    formats[position]?.numeric && "text-right",
                  )}
                  key={key}
                  scope="col"
                >
                  {item}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {keyedByPosition(rows, (row) => JSON.stringify(row)).map(({ item, key }, position) => (
              <SqlRow
                formats={formats}
                key={key}
                row={item}
                state={rowStates?.[position] ?? "plain"}
              />
            ))}
          </tbody>
        </table>
      </SidewaysScroll>
    </div>
  );
}

type Table = {
  columns: readonly { name: string; type: string }[];
  name: string;
  rows: readonly (readonly ActivityCell[])[];
};

const OPEN_ROW_LIMIT = 6;

export function SqlTableViewer({ table }: { table: Table }) {
  const t = useExtracted();

  return (
    <details className={cn(ACTIVITY_BOX_CLASS, "group")} open={table.rows.length <= OPEN_ROW_LIMIT}>
      <summary className="focus-visible:ring-ring/50 flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-3.5 py-2 outline-none select-none focus-visible:ring-[3px] [&::-webkit-details-marker]:hidden">
        <Table2 aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        <span className="font-mono text-sm font-semibold">{table.name}</span>
        {/* Open, the table's own header names the columns. */}
        <span className="text-muted-foreground min-w-0 flex-1 font-mono text-xs group-open:hidden">
          {table.columns.map((column) => column.name).join(", ")}
        </span>
        <span className="text-muted-foreground ms-auto shrink-0 text-xs tabular-nums">
          {t("{count, plural, one {# row} other {# rows}}", { count: table.rows.length })}
        </span>
        <FoldChevron />
      </summary>

      {/* The table is the lower part of this box, not a second box inside it. */}
      <SqlRowsTable
        caption={t("Table {name}", { name: table.name })}
        className="rounded-t-none border-x-0 border-b-0"
        columns={table.columns.map((column) => column.name)}
        rows={table.rows}
      />
    </details>
  );
}
