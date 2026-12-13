"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type PathChapterView } from "./path-phases";

type Cell = NonNullable<PathChapterView["cells"]>[number];

const CELL_CLASS: Readonly<Record<Cell, string>> = {
  done: "bg-success",
  known: "bg-success",
  next: "ring-success ring-1 ring-inset",
  todo: "bg-surface-3",
};

/** The chapter the learner is in, a cell per lesson: done, the next one outlined, the rest on the track. */
export function ChapterCells({ cells }: { cells: readonly Cell[] }) {
  const t = useExtracted();
  const done = cells.filter((cell) => cell === "done" || cell === "known").length;

  return (
    <span className="flex flex-wrap gap-0.75" data-slot="chapter-cells">
      {cells.map((cell, index) => (
        <span
          aria-hidden="true"
          className={cn("size-2 rounded-[2px]", CELL_CLASS[cell])}
          data-cell={cell}
          // oxlint-disable-next-line react/no-array-index-key -- A cell is its lesson's place in the chapter.
          key={index}
        />
      ))}
      <span className="sr-only">
        {t(
          "{total, plural, one {{done, number} of # lesson done} other {{done, number} of # lessons done}}",
          { done, total: cells.length },
        )}
      </span>
    </span>
  );
}
