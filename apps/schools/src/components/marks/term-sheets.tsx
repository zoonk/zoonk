"use client";

import { type SkillToGrade } from "@zoonk/core/schools/marks/get-marks";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import { ClosedMarkSheet } from "./closed-mark-sheet";
import { AddColumnSheet, ColumnSheet } from "./column-sheets";
import { ResultSheet } from "./result-sheet";
import {
  type GradeColumn,
  type GradeStudent,
  getCellScale,
  getTermScale,
  isAllBySkill,
  toResult,
  toSaved,
} from "./sheet-view";
import { SkillSheet } from "./skill-sheet";
import { type OpenedSheet } from "./term-table";
import { type useMarkSaver } from "./use-mark-saver";

/** Whatever was opened from a term's table: a column, a closed mark, or how a result was made. */
export function TermSheets({
  columns,
  grades,
  onAdded,
  onClose,
  save,
  sheet,
  skills,
  students,
  term,
  termName,
}: Pick<ReturnType<typeof useMarkSaver>, "save"> & {
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  /** Something new to grade is saved. */
  onAdded: () => void;
  onClose: () => void;
  sheet: OpenedSheet | null;
  skills: readonly SkillToGrade[];
  students: readonly GradeStudent[];
  term: SeenGrades["terms"][number];
  termName: string;
}) {
  const { classSubjectId, may, scales } = grades;

  if (!sheet) {
    return null;
  }

  if (sheet.is === "add") {
    const Sheet = isAllBySkill(grades) ? SkillSheet : AddColumnSheet;

    return (
      <Sheet
        grades={grades}
        onAdded={onAdded}
        onClose={onClose}
        skills={skills}
        termKey={term.key}
      />
    );
  }

  if (sheet.is === "column") {
    return (
      <ColumnSheet
        classSubjectId={classSubjectId}
        column={sheet.column}
        marks={students.filter(({ cells }) => cells[sheet.column.id]?.isTyped).length}
        onClose={onClose}
      />
    );
  }

  const enrollmentId = sheet.is === "closed" ? sheet.student.enrollmentId : sheet.enrollmentId;
  const student = students.find((one) => one.enrollmentId === enrollmentId);

  if (!student) {
    return null;
  }

  if (sheet.is === "closed") {
    const { column } = sheet;
    const own = getCellScale({ grades, kind: column.kind, student, termKey: term.key });

    return (
      isMarked(own) && (
        <ClosedMarkSheet
          classSubjectId={classSubjectId}
          column={column}
          onClose={onClose}
          scale={own}
          student={student}
        />
      )
    );
  }

  const scale = getTermScale({ scales, student, termKey: term.key });

  if (!isMarked(scale)) {
    return null;
  }

  return (
    <ResultSheet
      classSubjectId={classSubjectId}
      columns={columns}
      grades={grades}
      mayChange={may.changeMarks && !student.terms[term.key]?.isClosed}
      onClose={onClose}
      onExcuse={(columnId) =>
        save([
          {
            columnId,
            enrollmentId,
            typed: { is: "excused" },
            was: toSaved(
              grades.students.find((one) => one.enrollmentId === enrollmentId)?.cells[columnId],
            ),
          },
        ])
      }
      scale={scale}
      student={student}
      termKey={term.key}
      termName={termName}
      value={toResult({ columns, scale, student, termKey: term.key }).value}
    />
  );
}
