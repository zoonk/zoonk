"use client";

import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type TypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CountMark } from "../look/count-mark";
import { type CellMove, MarkCell, ShownMark } from "./mark-cell";
import { ResultText } from "./mark-text";
import { MarksTable } from "./marks-table";
import { missingGrades } from "./missing-grade";
import {
  type GradeColumn,
  type GradeStudent,
  getCellScale,
  getTermScale,
  hasOnlyComments,
  hasOverall,
  isBySkill,
  toResult,
  toSaved,
} from "./sheet-view";
import { ColumnTabs, TermHead } from "./term-head";
import { type MarkPlace, type TypedPlace, toMarkKey, type useMarkSaver } from "./use-mark-saver";
import { useMissingName } from "./use-missing-name";
import { usePasteMarks } from "./use-paste-marks";
import { type TableData, focusMark, usePickedColumn } from "./use-picked-column";

export type OpenedSheet =
  | { column: GradeColumn; is: "closed"; student: GradeStudent }
  | { column: GradeColumn; is: "column" }
  | { enrollmentId: string; is: "result" }
  | { is: "add" };

const STEPS = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] } as const;

/** What one student's term adds up to, which opens how it was made. */
function ResultCell({
  missing,
  onOpen,
  scale,
  student,
  termKey,
  value,
  words,
}: {
  missing: number;
  onOpen: () => void;
  scale: SeenGrades["scales"][string] | null;
  student: GradeStudent;
  termKey: string;
  value: number | null;
  words: Words;
}) {
  const nameMissing = useMissingName();

  if (!isMarked(scale)) {
    return student.terms[termKey]?.hasComment && <DoneMark className="ms-auto me-2" />;
  }

  return (
    <button
      aria-haspopup="dialog"
      className="mark-box inline-flex min-w-16 items-center justify-end gap-2 text-end text-lg"
      onClick={onOpen}
      type="button"
    >
      <span className="sr-only">{`${student.name.full}, ${words.term} `}</span>
      <ResultText scale={scale} value={value} />
      {missing > 0 && (
        <CountMark
          className="order-first"
          count={missing}
          tone="needed"
          label={nameMissing(missing)}
        />
      )}
    </button>
  );
}

/** To the next box there is that way: whoever left, or doesn't owe a mark, has none. */
function moveMark({
  from,
  to,
  columns,
  students,
  table,
}: {
  from: MarkPlace;
  to: CellMove;
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
  table: HTMLDivElement | null;
}) {
  const [dx, dy] = STEPS[to];
  const x = columns.findIndex(({ id }) => id === from.columnId);
  const y = students.findIndex(({ enrollmentId }) => enrollmentId === from.enrollmentId);

  const onTheWay = Array.from({ length: columns.length + students.length }, (_, index) => ({
    column: x + dx * (index + 1),
    student: y + dy * (index + 1),
  }));

  onTheWay.some((place) => focusMark(table, place));
}

/** One term: a column for each thing that counts, and the result as it's typed. */
export function TermTable({
  columns,
  grades,
  mine,
  onOpen,
  picker,
  save,
  saved,
  students,
  table,
  term,
  words,
}: ReturnType<typeof useMarkSaver> &
  TableData & {
    grades: SeenGrades;
    onOpen: (sheet: OpenedSheet) => void;
    picker: React.ReactNode;
    words: Words;
  }) {
  const { may, scales } = grades;
  const mayChangeColumns = may.changeMarks && !term.hasClosed && !hasOnlyComments(grades);

  const hasResult = hasOverall({ columns, grades, students, term });

  const toTyped = (student: GradeStudent, columnId: string, typed: TypedMark): TypedPlace => ({
    columnId,
    enrollmentId: student.enrollmentId,
    typed,
    was: toSaved(
      grades.students.find((one) => one.enrollmentId === student.enrollmentId)?.cells[columnId],
    ),
  });

  const paste = usePasteMarks({ columns, grades, save, students, termKey: term.key, toTyped });

  const drawResult = (student: GradeStudent) => {
    const scale = getTermScale({ scales, student, termKey: term.key });
    const { missing: count, value } = toResult({ columns, scale, student, termKey: term.key });

    // In a class of several grades, one with levels alone has no result beside the others' numbers.
    if (value === null && isBySkill(grades, student)) {
      return null;
    }

    return (
      <ResultCell
        missing={count}
        onOpen={() => onOpen({ enrollmentId: student.enrollmentId, is: "result" })}
        scale={scale}
        student={student}
        termKey={term.key}
        value={value}
        words={words}
      />
    );
  };

  const drawCell = (student: GradeStudent, column: GradeColumn) => {
    const cell = student.cells[column.id];
    const scale = getCellScale({ grades, kind: column.kind, student, termKey: term.key });
    const isClosed = student.terms[term.key]?.isClosed ?? false;
    const place = { columnId: column.id, enrollmentId: student.enrollmentId };
    const label = `${student.name.full}, ${column.title}`;

    if (!cell || cell.state === "notOwed" || !isMarked(scale)) {
      return null;
    }

    if (may.changeMarks && !isClosed) {
      return (
        <MarkCell
          cell={cell}
          hasLetters={column.kind === "habit"}
          isFailed={mine.get(toMarkKey(place))?.isFailed ?? false}
          label={label}
          onMove={(to) => moveMark({ columns, from: place, students, table: table.current, to })}
          onPaste={(text) => paste(place, text)}
          onType={(typed) => save([toTyped(student, column.id, typed)])}
          scale={scale}
        />
      );
    }

    const open = () => onOpen({ column, is: "closed", student });

    return (
      <ShownMark
        cell={cell}
        hasLetters={column.kind === "habit"}
        label={label}
        onOpen={isClosed && may.changeClosed ? open : undefined}
        scale={scale}
      />
    );
  };

  const t = useExtracted();

  const { active, pick } = usePickedColumn({ columns, hasResult, scales, students, term });

  const missing = may.changeMarks
    ? Map.groupBy(
        missingGrades({ columns, students, termKey: term.key }),
        ({ column }) => column.id,
      )
    : null;

  const overall = t({ description: "A student's result for the term.", message: "Overall" });

  return (
    <>
      <ColumnTabs
        active={active}
        columns={columns}
        countMissing={(id) => missing?.get(id)?.length ?? 0}
        onPick={pick}
        overall={hasResult ? overall : null}
        onAdd={mayChangeColumns ? () => onOpen({ is: "add" }) : null}
      />
      <MarksTable
        head={
          <TermHead
            active={active}
            columns={columns}
            grades={grades}
            students={students}
            term={term}
            overall={hasResult ? overall : null}
            onOpen={mayChangeColumns ? onOpen : null}
          />
        }
        label={words.marks}
        picker={picker}
        ref={table}
        students={students}
      >
        {(student) => (
          <>
            {columns.map((column) => (
              <td
                className={cn("mark-cell", active !== column.id && "portrait:max-md:hidden")}
                key={column.id}
              >
                {drawCell(student, column)}
                {saved.has(
                  toMarkKey({ columnId: column.id, enrollmentId: student.enrollmentId }),
                ) && (
                  <CheckIcon
                    aria-label={t("Saved")}
                    className="text-success pointer-events-none absolute inset-s-1 top-1/2 size-4 -translate-y-1/2"
                  />
                )}
              </td>
            ))}
            {mayChangeColumns && <td className="portrait:max-md:hidden" />}
            {hasResult && (
              <td className={cn("text-end whitespace-nowrap", active && "portrait:max-md:hidden")}>
                {drawResult(student)}
              </td>
            )}
          </>
        )}
      </MarksTable>
    </>
  );
}
