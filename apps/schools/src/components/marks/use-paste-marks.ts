"use client";

import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type TypedMark, readTypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type GradeColumn, type GradeStudent, getCellScale, toSaved } from "./sheet-view";
import { type MarkPlace, type TypedPlace } from "./use-mark-saver";

const MOST_NAMED = 5;

type Pasted = { column: GradeColumn; student: GradeStudent; text: string };

/** Which mark each pasted value lands on, down and across from where it was pasted. A closed one stays. */
function placeRows({
  columns,
  from,
  students,
  termKey,
  text,
}: {
  columns: readonly GradeColumn[];
  from: MarkPlace;
  students: readonly GradeStudent[];
  termKey: string;
  text: string;
}): Pasted[] {
  const x = columns.findIndex(({ id }) => id === from.columnId);
  const y = students.findIndex(({ enrollmentId }) => enrollmentId === from.enrollmentId);
  const rows = text.replace(/\r?\n$/u, "").split(/\r?\n/u);

  return rows.flatMap((row, down) =>
    row.split("\t").flatMap((value, across) => {
      const student = students[y + down];
      const column = columns[x + across];

      return student &&
        column &&
        student.cells[column.id]?.state !== "notOwed" &&
        !student.terms[termKey]?.isClosed
        ? [{ column, student, text: value }]
        : [];
    }),
  );
}

/** Fills a column copied from a spreadsheet. A blank takes no mark away, and what isn't a mark is said. */
export function usePasteMarks({
  columns,
  grades,
  save,
  students,
  termKey,
  toTyped,
}: {
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  save: (marks: readonly TypedPlace[]) => void;
  students: readonly GradeStudent[];
  termKey: string;
  toTyped: (student: GradeStudent, columnId: string, typed: TypedMark) => TypedPlace;
}) {
  const t = useExtracted();

  return (from: MarkPlace, text: string) => {
    const read = placeRows({ columns, from, students, termKey, text }).map((one) => ({
      ...one,
      typed: readTypedMark({
        scale: getCellScale({ grades, kind: one.column.kind, student: one.student, termKey }),
        text: one.text,
      }),
    }));

    const unread = read.filter(({ typed }) => !typed).map((one) => one.text.trim());

    const marks = read.flatMap(({ column, student, typed }) =>
      typed && typed.is !== "blank" ? [{ column, student, typed }] : [],
    );

    if (marks.length > 0) {
      save(marks.map(({ column, student, typed }) => toTyped(student, column.id, typed)));

      showSuccessToast(
        t("{count, plural, one {# grade pasted} other {# grades pasted}}", { count: marks.length }),
        {
          label: t("Undo"),
          onClick: () =>
            save(
              marks.map(({ column, student }) =>
                toTyped(student, column.id, toSaved(student.cells[column.id])),
              ),
            ),
        },
      );
    }

    if (unread.length > 0) {
      showErrorToast(
        t({
          description: "Pasted text that isn't a mark on this school's scale, such as 'x, 11'.",
          message: "Left out: {values}",
          values: { values: [...new Set(unread)].slice(0, MOST_NAMED).join(", ") },
        }),
      );
    }
  };
}
