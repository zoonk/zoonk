"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { useState } from "react";
import { type RollMarks, markFromCards } from "./roll-marks";

/** A look at the class's cards, before the teacher says it's done. Null while the camera is closed. */
export function useRollCards({ codes, students }: Pick<Roll, "codes" | "students">) {
  const [seen, setSeen] = useState<ReadonlySet<string> | null>(null);

  return {
    close: () => setSeen(null),
    /** What the class would be, from the cards seen so far. */
    mark: (marks: RollMarks) =>
      seen
        ? markFromCards({
            codes,
            enrollmentIds: students.map(({ enrollmentId }) => enrollmentId),
            marks,
            seen,
          })
        : marks,
    open: () => setSeen(new Set()),
    see: (enrollmentIds: readonly string[]) =>
      setSeen((before) => {
        const isNew = before && enrollmentIds.some((id) => !before.has(id));
        return isNew ? new Set([...before, ...enrollmentIds]) : before;
      }),
    seen,
  };
}
