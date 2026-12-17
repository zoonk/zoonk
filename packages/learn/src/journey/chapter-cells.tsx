"use client";

import { useExtracted } from "next-intl";
import { type PathChapterView } from "./path-stages";

type Cell = NonNullable<PathChapterView["cells"]>[number];

export function ChapterCells({ cells }: { cells: readonly Cell[] }) {
  const t = useExtracted();
  const done = cells.filter((cell) => cell === "done" || cell === "known").length;

  return (
    <span className="text-muted-foreground tabular-nums">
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
