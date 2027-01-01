"use client";

import { type ActivityCell } from "@zoonk/core/library/activities/activity-expected-answer";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { fractionDigitsFor, getNumberFormatter } from "@zoonk/utils/localized-number";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";

type RowState = "extra" | "missing" | "plain";

/** SQL's own word, never translated. */
const NULL_TEXT = "NULL";

const CELL_TEXT_CLASS = "inline-block w-max max-w-120 align-top wrap-anywhere whitespace-pre-wrap";

function plainNumber(locale: string, value: number) {
  return getNumberFormatter(locale, {
    maximumFractionDigits: Math.max(3, fractionDigitsFor(value)),
    useGrouping: false,
  });
}

function columnFormat(
  rows: readonly (readonly ActivityCell[])[],
  position: number,
  locale: string,
) {
  const values = rows.map((row) => row[position]).filter((value) => value !== null);

  if (values.length === 0 || !values.every((value) => typeof value === "number")) {
    return null;
  }

  const digits = Math.max(
    ...values.map(
      (value) =>
        plainNumber(locale, value)
          .formatToParts(value)
          .find((part) => part.type === "fraction")?.value.length ?? 0,
    ),
  );

  return getNumberFormatter(locale, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
    useGrouping: false,
  });
}

function Cell({ value, format }: { value: ActivityCell; format: Intl.NumberFormat | null }) {
  const locale = useAppLocale();

  if (value === null) {
    return <span className="text-muted-foreground italic">{NULL_TEXT}</span>;
  }

  if (typeof value === "number") {
    return (format ?? plainNumber(locale, value)).format(value);
  }

  return <span className={CELL_TEXT_CLASS}>{value}</span>;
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
            "px-3.5 py-1.5 whitespace-nowrap",
            formats[position] && "text-right tabular-nums",
          )}
          key={key}
        >
          <Cell value={item} format={formats[position] ?? null} />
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

  const headers = keyedByPosition(columns, (column) => column).map(({ item, key }, position) => (
    <th
      className={cn(
        "px-3.5 py-1.5 text-left font-normal whitespace-nowrap",
        formats[position] && "text-right",
      )}
      key={key}
      scope="col"
    >
      <span className={CELL_TEXT_CLASS}>{item}</span>
    </th>
  ));

  return (
    <div className={cn(ACTIVITY_BOX_CLASS, "overflow-hidden", className)}>
      <SidewaysScroll label={caption}>
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted/60 text-muted-foreground font-code text-xs">
            <tr>{headers}</tr>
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

/** A table the learner asks things of. A long one folds, so the query stays on the screen. */
function SqlTableViewer({ table }: { table: Table }) {
  const t = useExtracted();
  const isLong = table.rows.length > OPEN_ROW_LIMIT;

  const rows = (
    <SqlRowsTable
      caption={t("Table {name}", { name: table.name })}
      className="rounded-t-none border-x-0 border-b-0"
      columns={table.columns.map((column) => column.name)}
      rows={table.rows}
    />
  );

  if (!isLong) {
    return (
      <div className={ACTIVITY_BOX_CLASS}>
        <p className="font-code px-3.5 py-2 text-sm font-semibold">{table.name}</p>
        {rows}
      </div>
    );
  }

  return (
    <details className={cn(ACTIVITY_BOX_CLASS, "group")}>
      <summary className="focus-visible:ring-ring/50 flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-3.5 py-2 outline-none select-none focus-visible:ring-[3px] [&::-webkit-details-marker]:hidden">
        <span className="font-code text-sm font-semibold">{table.name}</span>
        {/* Open, the table's own header names the columns. */}
        <span className="text-muted-foreground font-code min-w-0 flex-1 text-xs group-open:hidden">
          {table.columns.map((column) => column.name).join(", ")}
        </span>
        <span className="ms-auto">
          <FoldChevron />
        </span>
      </summary>

      {rows}
    </details>
  );
}

/** Tables narrow enough to share a row do, and several are drawn tighter, so the query under them starts on a phone's screen. */
export function SqlTables({ tables }: { tables: readonly Table[] }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start gap-2 *:max-w-full *:min-w-0 *:grow",
        tables.length > 1 && "[&_:is(td,th,p)]:px-2.5 [&_:is(td,th,p)]:py-1",
      )}
    >
      {tables.map((table) => (
        <SqlTableViewer key={table.name} table={table} />
      ))}
    </div>
  );
}
