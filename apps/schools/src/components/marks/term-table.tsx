"use client";

import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type TypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type CellMove, MarkCell, ShownMark } from "./mark-cell";
import { ResultText } from "./mark-text";
import { MarksHead, MarksTable } from "./marks-table";
import {
  type GradeColumn,
  type GradeStudent,
  getCellScale,
  getTermScale,
  toResult,
  toSaved,
} from "./sheet-view";
import { type MarkPlace, type TypedPlace, toMarkKey, type useMarkSaver } from "./use-mark-saver";
import { usePasteMarks } from "./use-paste-marks";

export type OpenedSheet =
  | { column: GradeColumn; is: "closed"; student: GradeStudent }
  | { column: GradeColumn; is: "column" }
  | { enrollmentId: string; is: "result" }
  | { is: "add" };

type Term = SeenGrades["terms"][number];

/** What still reads as a letter, such as E or N/A. */
const LONGEST_LETTERS = 3;

const STEPS = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] } as const;

/** Puts the keyboard on one mark, wherever it is in the table. False when it has no box to type in. */
export function focusMark(table: HTMLElement | null, place: MarkPlace): boolean {
  const field = table?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(toMarkKey(place))}"]`);
  field?.focus();
  field?.scrollIntoView({ block: "nearest", inline: "nearest" });
  return Boolean(field);
}

/** A column's name, which opens what it is for whoever may change it. */
function ColumnHead({
  column,
  isWide,
  onOpen,
}: {
  column: GradeColumn;
  isWide: boolean;
  onOpen: (() => void) | null;
}) {
  return (
    <MarksHead className={cn("px-1 text-end font-medium", isWide ? "min-w-40" : "min-w-20")}>
      {onOpen ? (
        <Button
          aria-haspopup="dialog"
          className="text-muted-foreground h-11 max-w-36 min-w-0 px-2 text-xs"
          onClick={onOpen}
          variant="ghost"
        >
          <span className="truncate">{column.title}</span>
        </Button>
      ) : (
        <span className="text-muted-foreground ms-auto block max-w-36 truncate px-2 text-xs">
          {column.title}
        </span>
      )}
    </MarksHead>
  );
}

/** The first column says what it is, and the ones after it have a column beside them that does. */
function AddColumn({ isFirst, onOpen }: { isFirst: boolean; onOpen: () => void }) {
  const t = useExtracted();
  const label = t({ description: "Adds a column to a class's marks.", message: "Add a column" });

  return isFirst ? (
    <Button
      aria-haspopup="dialog"
      className="whitespace-nowrap"
      onClick={onOpen}
      size="sm"
      variant="outline"
    >
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {label}
    </Button>
  ) : (
    <Button
      aria-haspopup="dialog"
      aria-label={label}
      icon={<PlusIcon aria-hidden="true" />}
      onClick={onOpen}
      size="icon-sm"
      variant="ghost"
    />
  );
}

/** What one student's term adds up to, which opens how it was made. */
function ResultCell({
  onOpen,
  scale,
  student,
  termKey,
  value,
  words,
}: {
  onOpen: () => void;
  scale: SeenGrades["scales"][string] | null;
  student: GradeStudent;
  termKey: string;
  value: number | null;
  words: Words;
}) {
  if (!isMarked(scale)) {
    return student.terms[termKey]?.hasComment && <DoneMark className="ms-auto me-2" />;
  }

  return (
    <button
      aria-haspopup="dialog"
      aria-label={`${student.name.full}, ${words.term}`}
      className="hover:bg-muted focus-visible:ring-ring/50 h-11 min-w-16 rounded-md px-2 text-end outline-none focus-visible:ring-[3px]"
      onClick={onOpen}
      type="button"
    >
      <ResultText scale={scale} value={value} />
    </button>
  );
}

/** One term: a column for each thing that counts, and the result as it's typed. */
export function TermTable({
  columns,
  grades,
  mine,
  onOpen,
  picker,
  save,
  students,
  table,
  term,
  words,
}: ReturnType<typeof useMarkSaver> & {
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  onOpen: (sheet: OpenedSheet) => void;
  picker: React.ReactNode;
  students: readonly GradeStudent[];
  table: React.RefObject<HTMLDivElement | null>;
  term: Term;
  words: Words;
}) {
  const { may, scales } = grades;
  const mayChangeColumns = may.changeMarks && !term.hasClosed;
  // Where each skill has its own level, there's nothing for them to add up to.
  const hasResult = !grades.isBySkill || columns.some(({ weight }) => weight > 0);

  /** Words take more room than a number or a letter. */
  const isWide = ({ kind }: GradeColumn) =>
    Object.values(kind === "habit" ? grades.habitScales : scales).some(
      (scale) =>
        scale.kind === "levels" &&
        scale.levels.some(({ label }) =>
          Object.values(label).some((words) => words.length > LONGEST_LETTERS),
        ),
    );

  const toTyped = (student: GradeStudent, columnId: string, typed: TypedMark): TypedPlace => ({
    columnId,
    enrollmentId: student.enrollmentId,
    typed,
    was: toSaved(
      grades.students.find((one) => one.enrollmentId === student.enrollmentId)?.cells[columnId],
    ),
  });

  const paste = usePasteMarks({ columns, grades, save, students, termKey: term.key, toTyped });

  /** To the next box there is that way: whoever left, or doesn't owe a mark, has none. */
  const move = (from: MarkPlace, to: CellMove) => {
    const [dx, dy] = STEPS[to];
    const x = columns.findIndex(({ id }) => id === from.columnId);
    const y = students.findIndex(({ enrollmentId }) => enrollmentId === from.enrollmentId);

    const onTheWay = Array.from({ length: columns.length + students.length }, (_, index) => ({
      column: columns[x + dx * (index + 1)],
      student: students[y + dy * (index + 1)],
    }));

    onTheWay.some(
      ({ column, student }) =>
        column &&
        student &&
        focusMark(table.current, { columnId: column.id, enrollmentId: student.enrollmentId }),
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
          isFailed={mine.get(toMarkKey(place))?.isFailed ?? false}
          label={label}
          name={toMarkKey(place)}
          onMove={(to) => move(place, to)}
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
        label={label}
        onOpen={isClosed && may.changeClosed ? open : undefined}
        scale={scale}
      />
    );
  };

  return (
    <MarksTable
      head={
        <>
          {columns.map((column) => (
            <ColumnHead
              column={column}
              isWide={isWide(column)}
              key={column.id}
              onOpen={mayChangeColumns ? () => onOpen({ column, is: "column" }) : null}
            />
          ))}
          {mayChangeColumns && (
            <MarksHead className="w-11 ps-1 text-end font-medium">
              <AddColumn isFirst={columns.length === 0} onOpen={() => onOpen({ is: "add" })} />
            </MarksHead>
          )}
          {hasResult && <MarksHead>{words.term}</MarksHead>}
        </>
      }
      label={words.marks}
      picker={picker}
      ref={table}
      students={students}
    >
      {(student) => (
        <>
          {columns.map((column) => (
            <td className="px-1 text-end" key={column.id}>
              {drawCell(student, column)}
            </td>
          ))}
          {mayChangeColumns && <td />}
          {hasResult && (
            <td className="text-end whitespace-nowrap">
              <ResultCell
                onOpen={() => onOpen({ enrollmentId: student.enrollmentId, is: "result" })}
                scale={getTermScale({ scales, student, termKey: term.key })}
                student={student}
                termKey={term.key}
                value={
                  toResult({
                    columns,
                    scale: getTermScale({ scales, student, termKey: term.key }),
                    student,
                    termKey: term.key,
                  }).value
                }
                words={words}
              />
            </td>
          )}
        </>
      )}
    </MarksTable>
  );
}
