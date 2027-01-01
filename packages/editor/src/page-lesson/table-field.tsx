"use client";

import { type CodeBlock } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { newRow } from "./new-screen";
import { readPastedTable } from "./paste-code";
import { TheirWords, type Theirs } from "./their-words";

type TableBlock = Extract<CodeBlock, { type: "table" }>;

/** Columns are only ever added at the end, so a place names one for good. */
type Column = { at: number; name: string };

type CellProps = Pick<
  React.ComponentProps<"textarea">,
  "aria-invalid" | "lang" | "onPaste" | "rows"
>;

const CELL_CLASS =
  "placeholder:text-muted-foreground focus-visible:ring-ring/50 field-sizing-content w-full min-w-28 resize-none rounded-sm bg-transparent p-1 text-sm leading-snug outline-none focus-visible:ring-2 pointer-coarse:text-base";

function useColumnName() {
  const t = useExtracted();

  return ({ at, name }: Column) =>
    name.trim() ||
    t({
      description: "A column of a table in a lesson, by its {number}, while it has no name.",
      message: "Column {number}",
      values: { number: String(at + 1) },
    });
}

function NameCell({
  cell,
  column,
  onWrite,
}: {
  cell: CellProps;
  column: Column;
  onWrite: (words: string) => void;
}) {
  const t = useExtracted();
  const columnName = useColumnName();

  return (
    <th className="border-b p-1 align-top" scope="col">
      <textarea
        {...cell}
        aria-label={columnName(column)}
        className={cn(CELL_CLASS, "font-semibold")}
        onChange={(event) => onWrite(event.target.value)}
        placeholder={
          column.at === 0
            ? t({
                description:
                  "[billing] Example of a column's name in a table of a product's plans.",
                message: "Plan",
              })
            : t({
                description:
                  "[billing] Example of a column's name in a table of a product's plans.",
                message: "Invoices a month",
              })
        }
        value={column.name}
      />
    </th>
  );
}

function TableRow({
  cell,
  cells,
  columns,
  number,
  onRemove,
  onWrite,
  theirsAt,
}: {
  cell: CellProps;
  cells: readonly string[];
  columns: readonly Column[];
  number: number;
  /** Left out for a table's only row. */
  onRemove?: () => void;
  onWrite: (column: number, words: string) => void;
  theirsAt: (column: number) => Theirs;
}) {
  const t = useExtracted();
  const columnName = useColumnName();

  return (
    <tr className="border-b last:border-b-0">
      {columns.map((column) => (
        <td className="p-1 align-top" key={column.at}>
          <textarea
            {...cell}
            aria-label={t({
              description: "A cell of a table in a lesson: its {column} and its {row}.",
              message: "{column}, row {row}",
              values: { column: columnName(column), row: String(number) },
            })}
            className={CELL_CLASS}
            onChange={(event) => onWrite(column.at, event.target.value)}
            value={cells[column.at] ?? ""}
          />
          <TheirWords onTake={(words) => onWrite(column.at, words)} theirs={theirsAt(column.at)} />
        </td>
      ))}
      <td className="w-0 p-1 align-top">
        {onRemove && (
          <Button
            aria-label={t("Take this one out")}
            className="text-muted-foreground"
            onClick={onRemove}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        )}
      </td>
    </tr>
  );
}

export function TableField({
  block: { header, rows },
  language,
  onChange,
  problem,
  theirsAt,
}: {
  block: TableBlock;
  language: string;
  onChange: (change: Partial<TableBlock>) => void;
  problem?: string;
  theirsAt: (...path: string[]) => Theirs;
}) {
  const t = useExtracted();
  const columns = header.map((name, at): Column => ({ at, name }));
  const isEmpty = [header, ...rows.map(({ cells }) => cells)].flat().every((words) => !words);

  const cell: CellProps = {
    "aria-invalid": problem ? true : undefined,
    lang: language,
    onPaste: (event) => {
      const pasted = isEmpty ? readPastedTable(event.clipboardData.getData("text/plain")) : null;

      if (pasted) {
        event.preventDefault();
        onChange({ header: pasted.header, rows: pasted.rows.map((cells) => newRow(cells)) });
      }
    },
    rows: 1,
  };

  const write = (id: string, column: number, words: string) =>
    onChange({
      rows: rows.map((row) =>
        row.id === id
          ? {
              ...row,
              cells: columns.map(({ at }) => (at === column ? words : (row.cells[at] ?? ""))),
            }
          : row,
      ),
    });

  return (
    <div className="flex min-w-0 flex-col gap-2 p-2 pe-12">
      <SidewaysScroll
        label={t({ description: "A table in a lesson.", message: "Table" })}
        role="region"
      >
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {columns.map((column) => (
                <NameCell
                  cell={cell}
                  column={column}
                  key={column.at}
                  onWrite={(words) => onChange({ header: header.with(column.at, words) })}
                />
              ))}
              <td className="border-b" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ cells, id }, row) => (
              <TableRow
                cell={cell}
                cells={cells}
                columns={columns}
                key={id}
                number={row + 1}
                onRemove={
                  rows.length > 1
                    ? () => onChange({ rows: rows.filter((other) => other.id !== id) })
                    : undefined
                }
                onWrite={(column, words) => write(id, column, words)}
                theirsAt={(column) => theirsAt("rows", String(row), "cells", String(column))}
              />
            ))}
          </tbody>
        </table>
      </SidewaysScroll>
      <div className="flex flex-wrap gap-2">
        {rows.length < PAGE_LESSON_LIMITS.tableRows && (
          <Button
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() => onChange({ rows: [...rows, newRow(header.map(() => ""))] })}
            size="sm"
            variant="outline"
          >
            {t({ description: "Adds a row to a table.", message: "Row" })}
          </Button>
        )}
        {header.length < PAGE_LESSON_LIMITS.tableColumns && (
          <Button
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() =>
              onChange({
                header: [...header, ""],
                rows: rows.map((row) => ({ ...row, cells: [...row.cells, ""] })),
              })
            }
            size="sm"
            variant="outline"
          >
            {t({ description: "Adds a column to a table.", message: "Column" })}
          </Button>
        )}
      </div>
    </div>
  );
}
