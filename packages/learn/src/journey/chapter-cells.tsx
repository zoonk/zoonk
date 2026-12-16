"use client";

import { useExtracted } from "next-intl";
import { ProgressRing } from "../_components/progress-ring";
import { type PathChapterView } from "./path-phases";

type Cell = NonNullable<PathChapterView["cells"]>[number];

export function ChapterCells({ cells }: { cells: readonly Cell[] }) {
  const t = useExtracted();
  const done = cells.filter((cell) => cell === "done" || cell === "known").length;

  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 tabular-nums">
      <ProgressRing
        className="size-4 shrink-0"
        share={cells.length > 0 ? done / cells.length : 0}
      />
      <span aria-hidden="true">{`${done}/${cells.length}`}</span>
      <span className="sr-only">
        {t(
          "{total, plural, one {{done, number} of # lesson done} other {{done, number} of # lessons done}}",
          { done, total: cells.length },
        )}
      </span>
    </span>
  );
}
