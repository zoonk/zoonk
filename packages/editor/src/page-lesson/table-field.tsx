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

const CELL_CLASS =
  "placeholder:text-muted-foreground focus-visible:ring-ring/50 field-sizing-content w-full min-w-28 resize-none rounded-sm bg-transparent p-1 text-sm leading-snug outline-none focus-visible:ring-2 pointer-coarse:text-base";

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
  const isEmpty = [header, ...rows.map(({ cells }) => cells)].flat().every((cell) => !cell);

  const paste = (event: React.ClipboardEvent) => {
    const pasted = isEmpty ? readPastedTable(event.clipboardData.getData("text/plain")) : null;

    if (pasted) {
      event.preventDefault();
      onChange({ header: pasted.header, rows: pasted.rows.map((cells) => newRow(cells)) });
    }
  };

  const cell = {
    "aria-invalid": problem ? true : undefined,
    lang: language,
    onPaste: paste,
    rows: 1,
  };

  const write = (id: string, column: number, words: string) =>
    onChange({
      rows: rows.map((row) =>
        row.id === id
          ? {
              ...row,
              cells: header.map((_, at) => (at === column ? words : (row.cells[at] ?? ""))),
            }
          : row,
      ),
    });

  const columnName = (column: number) =>
    header[column]?.trim() ||
    t({
      description: "A column of a table in a lesson, by its {number}, while it has no name.",
      message: "Column {number}",
      values: { number: String(column + 1) },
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
              {header.map((name, column) => (
                <th className="border-b p-1 align-top" key={column} scope="col">
                  <textarea
                    {...cell}
                    aria-label={columnName(column)}
                    className={cn(CELL_CLASS, "font-semibold")}
                    onChange={({ target: { value } }) =>
                      onChange({ header: header.with(column, value) })
                    }
                    placeholder={
                      column === 0
                        ? t({
                            description:
                              "Example of a column's name in a table of a product's plans.",
                            message: "Plan",
                          })
                        : t({
                            description:
                              "Example of a column's name in a table of a product's plans.",
                            message: "Invoices a month",
                          })
                    }
                    value={name}
                  />
                </th>
              ))}
              <td />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ cells, id }, row) => (
              <tr className="border-b last:border-b-0" key={id}>
                {header.map((_, column) => (
                  <td className="p-1 align-top" key={column}>
                    <textarea
                      {...cell}
                      aria-label={t({
                        description: "A cell of a table in a lesson: its {column} and its {row}.",
                        message: "{column}, row {row}",
                        values: { column: columnName(column), row: String(row + 1) },
                      })}
                      className={CELL_CLASS}
                      onChange={({ target: { value } }) => write(id, column, value)}
                      value={cells[column] ?? ""}
                    />
                    <TheirWords
                      onTake={(words) => write(id, column, words)}
                      theirs={theirsAt("rows", String(row), "cells", String(column))}
                    />
                  </td>
                ))}
                <td className="w-0 p-1 align-top">
                  {rows.length > 1 && (
                    <Button
                      aria-label={t("Take this one out")}
                      className="text-muted-foreground"
                      onClick={() => onChange({ rows: rows.filter((other) => other.id !== id) })}
                      size="icon-sm"
                      variant="ghost"
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  )}
                </td>
              </tr>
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
