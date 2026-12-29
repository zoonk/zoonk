"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AHEAD_STEP_CLASS } from "../_components/day-segments";
import { type PathChapterView } from "./path-stages";

type Cell = NonNullable<PathChapterView["cells"]>[number];

const CELL_CLASS: Record<Cell, string> = {
  done: "bg-success",
  known: "bg-success",
  next: "ring-success ring-[1.5px] ring-inset",
  todo: AHEAD_STEP_CLASS,
  writing: "border-muted-foreground border border-dashed",
};

/**
 * The current chapter's lessons in this stage as a cell each: done in blue, the next one outlined,
 * the rest as lessons ahead, which hold on the current row's fill, and one not written yet
 * dashed, as a mind map not drawn yet is.
 */
export function ChapterCells({ cells }: { cells: readonly Cell[] }) {
  const t = useExtracted();
  const done = cells.filter((cell) => cell === "done" || cell === "known").length;

  return (
    <span className="flex items-center" data-slot="chapter-cells">
      <span aria-hidden="true" className="flex items-center gap-[3px]">
        {cells.map((cell, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A cell is its lesson's place in the chapter.
          <span className={cn("size-2 rounded-xs", CELL_CLASS[cell])} key={index} />
        ))}
      </span>
      <span className="sr-only">
        {t(
          "{total, plural, one {{done, number} of # lesson done} other {{done, number} of # lessons done}}",
          { done, total: cells.length },
        )}
      </span>
    </span>
  );
}
