import { type Cell } from "./cell";
import { type SeenGrades } from "./see-grades";

type Student = SeenGrades["students"][number];
type StudentTerm = Student["terms"][string];

/** A mark somebody typed is its value alone, nothing at all is null, and the rest say what they don't share. */
type PackedCell = Partial<Cell> | number | string | null;

type PackedStudent = Omit<Student, "cells" | "terms"> & {
  /** In the columns' order. */
  cells: PackedCell[];
  /** In the terms' order. */
  terms: Partial<StudentTerm>[];
};

/**
 * A class's marks as they travel to its page, which holds them twice: a year of thirty students is hundreds
 * of cells, and nearly all say the same four things beside their mark.
 */
export type PackedGrades = Omit<SeenGrades, "students"> & { students: PackedStudent[] };

const UNTYPED: Cell = { from: null, isAsked: false, isTyped: false, state: "notYet", value: null };
const TYPED: Cell = { ...UNTYPED, isTyped: true, state: "given" };

const toUsualTerm = ({ gradeKey }: Pick<Student, "gradeKey">): StudentTerm => ({
  fromBefore: [],
  gradeKey,
  hasComment: false,
  isClosed: false,
  isOurs: true,
  missing: 0,
  value: null,
  where: "here",
});

/** What isn't as usual, so what's left out is put back by spreading it over the usual one. */
function leaveOutUsual<Whole extends object>(whole: Whole, usual: Whole): Partial<Whole> {
  const usually = new Map<string, unknown>(Object.entries(usual));

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Some of its own fields.
  return Object.fromEntries(
    Object.entries(whole).filter(
      ([key, value]) => value !== usually.get(key) && !(Array.isArray(value) && value.length === 0),
    ),
  ) as Partial<Whole>;
}

function packCell(cell: Cell | undefined): PackedCell {
  if (!cell) {
    return null;
  }

  return cell.isTyped && cell.state === "given" && cell.value !== null
    ? cell.value
    : leaveOutUsual(cell, UNTYPED);
}

function unpackCell(packed: Exclude<PackedCell, null>): Cell {
  return typeof packed === "object" ? { ...UNTYPED, ...packed } : { ...TYPED, value: packed };
}

export function packGrades(grades: SeenGrades): PackedGrades {
  return {
    ...grades,
    students: grades.students.map((student) => ({
      ...student,
      cells: grades.columns.map(({ id }) => packCell(student.cells[id])),
      terms: grades.terms.map(({ key }) => {
        const usual = toUsualTerm(student);
        return leaveOutUsual(student.terms[key] ?? usual, usual);
      }),
    })),
  };
}

export function unpackGrades(packed: PackedGrades): SeenGrades {
  return {
    ...packed,
    students: packed.students.map((student) => ({
      ...student,
      cells: Object.fromEntries(
        packed.columns.flatMap(({ id }, index) => {
          const cell = student.cells[index] ?? null;
          return cell === null ? [] : [[id, unpackCell(cell)]];
        }),
      ),
      terms: Object.fromEntries(
        packed.terms.map(({ key }, index) => [
          key,
          { ...toUsualTerm(student), ...student.terms[index] },
        ]),
      ),
    })),
  };
}
