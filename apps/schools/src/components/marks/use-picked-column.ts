"use client";

import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { useEffect, useRef, useState } from "react";
import { missingGrades } from "./missing-grade";
import { type GradeColumn, type GradeStudent, getTermScale, toResult } from "./sheet-view";

/** Puts the keyboard on one mark, by its column and its row. False when it has no box to type in. */
export function focusMark(
  table: HTMLElement | null,
  { column, student }: { column: number; student: number },
): boolean {
  // A row starts with the student's name.
  const cell = table?.querySelector("tbody")?.rows[student]?.cells[column + 1];
  const field = cell?.querySelector<HTMLElement>("input, select");

  if (!field?.getClientRects().length) {
    return false;
  }

  field.focus();
  field?.scrollIntoView({ block: "nearest", inline: "nearest" });
  return Boolean(field);
}

/** Puts the keyboard on the first mark of what was just added to grade, once it's in the table. */
export function useFocusAdded({
  columns,
  table,
}: {
  columns: readonly GradeColumn[];
  table: React.RefObject<HTMLElement | null>;
}): () => void {
  const before = useRef<readonly string[] | null>(null);

  useEffect(() => {
    const added = before.current
      ? columns.findIndex(({ id }) => !before.current?.includes(id))
      : -1;

    if (added !== -1) {
      before.current = null;
      focusMark(table.current, { column: added, student: 0 });
    }
  }, [columns, table]);

  return () => {
    before.current = columns.map(({ id }) => id);
  };
}

export type TableData = {
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
  term: SeenGrades["terms"][number];
  table: React.RefObject<HTMLDivElement | null>;
};

/** Which column a phone shows, where there's room for one. None is the overall. */
export function usePickedColumn({
  columns,
  students,
  table,
  term,
  hasResult,
  scales,
}: TableData & { hasResult: boolean; scales: SeenGrades["scales"] }) {
  // An overall of nothing says nothing, so before the first grade it's what they're graded on that's open.
  const [picked, setPicked] = useState<string | null>(() => {
    const termKey = term.key;

    const hasGrade = students.some((student) => {
      const scale = getTermScale({ scales, student, termKey });
      return toResult({ columns, scale, student, termKey }).value !== null;
    });

    return hasGrade ? null : (columns[0]?.id ?? null);
  });

  const [seen, setSeen] = useState(() => columns.map((one) => one.id));

  if (columns.length !== seen.length) {
    setSeen(columns.map((one) => one.id));
    const added = columns.find((one) => !seen.includes(one.id));

    if (added) {
      setPicked(added.id);
    }
  }

  const active = columns.find(({ id }) => id === picked)?.id ?? (hasResult ? null : columns[0]?.id);
  const [first] = active === null ? missingGrades({ columns, students, termKey: term.key }) : [];

  const missing = first
    ? () => {
        setPicked(first.column.id);

        requestAnimationFrame(() =>
          focusMark(table.current, {
            column: columns.indexOf(first.column),
            student: students.indexOf(first.student),
          }),
        );
      }
    : null;

  return { active, missing, pick: setPicked };
}
