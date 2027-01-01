import { type Cell, addUpCells } from "@zoonk/core/schools/marks/cell";
import { pickScale } from "@zoonk/core/schools/marks/kind-scale";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type TypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { type TermResult } from "@zoonk/core/schools/places/term-result";
import { toMarkKey } from "./use-mark-saver";

export type GradeColumn = SeenGrades["columns"][number];
export type GradeStudent = SeenGrades["students"][number];

type Typed = ReadonlyMap<string, { isFailed: boolean; typed: TypedMark }>;

/** What the page read for one student in one column. */
export function toSaved(cell: Cell | undefined): TypedMark {
  if (!cell?.isTyped) {
    return { is: "blank" };
  }

  return cell.state === "excused" || cell.value === null
    ? { is: "excused" }
    : { is: "mark", value: cell.value };
}

function applyTyped(cell: Cell, typed: TypedMark): Cell {
  if (typed.is === "blank") {
    // What filled itself comes back once the page is read again.
    return cell.isTyped ? { ...cell, isTyped: false, state: "notYet", value: null } : cell;
  }

  return typed.is === "excused"
    ? { ...cell, isTyped: true, state: "excused", value: null }
    : { ...cell, isTyped: true, state: "given", value: typed.value };
}

/** The class with what was just typed over it, so every result adds up before anything is saved. */
export function applyMine({
  grades,
  mine,
}: {
  grades: SeenGrades;
  mine: Typed;
}): readonly GradeStudent[] {
  if (mine.size === 0) {
    return grades.students;
  }

  const typed = grades.students.map((student) => ({
    ...student,
    cells: Object.fromEntries(
      Object.entries(student.cells).map(([columnId, cell]) => {
        const own = mine.get(toMarkKey({ columnId, enrollmentId: student.enrollmentId }));
        return [columnId, own ? applyTyped(cell, own.typed) : cell];
      }),
    ),
  }));

  // By hand, a blank is a missing mark once somebody has theirs.
  const begun = new Set(
    grades.columns
      .filter(
        ({ id, kind }) =>
          (kind === "byHand" || isLine(kind)) &&
          typed.some(({ cells }) => cells[id]?.state === "given"),
      )
      .map(({ id }) => id),
  );

  return typed.map((student) => ({
    ...student,
    cells: Object.fromEntries(
      Object.entries(student.cells).map(([columnId, cell]) => [
        columnId,
        cell.state === "notYet" && begun.has(columnId)
          ? { ...cell, state: "missing" as const }
          : cell,
      ]),
    ),
  }));
}

/** The scale a student's term is on: the grade they earned it in, which isn't always the one they're in. */
export function getTermScale({
  scales,
  student,
  termKey,
}: Pick<SeenGrades, "scales"> & { student: GradeStudent; termKey: string }) {
  return scales[student.terms[termKey]?.gradeKey ?? student.gradeKey] ?? null;
}

/** What one of their marks in that term is on: a habit of work has levels of its own. */
export function getCellScale({
  grades: { habitScales, scales },
  kind,
  student,
  termKey,
}: {
  grades: Pick<SeenGrades, "habitScales" | "scales">;
  kind: GradeColumn["kind"];
  student: GradeStudent;
  termKey: string;
}) {
  const gradeKey = student.terms[termKey]?.gradeKey ?? student.gradeKey;
  return pickScale({ gradeKey, habitScales, kind, scales });
}

/** A skill's or a habit's column, whose level is its own and adds up with nothing. */
export function isLine(kind: GradeColumn["kind"]): boolean {
  return kind === "habit" || kind === "skill";
}

/** Whether any of the class gets a level for each habit of work. */
export function marksHabits({ habitScales, students }: SeenGrades): boolean {
  return students.some(({ gradeKey }) => habitScales[gradeKey]);
}

/** Whether a student's grade has a level for each official skill, and nothing for the subject. */
export function isBySkill(
  { skillGrades }: Pick<SeenGrades, "skillGrades">,
  { gradeKey }: Pick<GradeStudent, "gradeKey">,
): boolean {
  return skillGrades.includes(gradeKey);
}

/** Whether nobody here has a mark for the subject, so a class of several grades still has one for the others. */
export function isAllBySkill(grades: Pick<SeenGrades, "skillGrades" | "students">): boolean {
  return grades.students.every((student) => isBySkill(grades, student));
}

/** What a student's term adds up to on screen. A closed one, or one from another school, is as it was saved. */
export function toResult({
  columns,
  scale,
  student,
  termKey,
}: {
  columns: readonly GradeColumn[];
  scale: SeenGrades["scales"][string] | null;
  student: GradeStudent;
  termKey: string;
}): TermResult {
  const term = student.terms[termKey];

  if (term?.isClosed || term?.where !== "here") {
    return { missing: 0, value: term?.value ?? null };
  }

  return addUpCells({
    cells: [
      ...term.fromBefore,
      ...columns.flatMap(({ id, isRecovery, weight }) => {
        const cell = student.cells[id];
        return cell && !isRecovery ? [{ cell, weight }] : [];
      }),
    ],
    scale,
  });
}

/** Few enough to be the ones who didn't hand it in, and not the ones whose grade comes next. */
const FEW = 2;
const MOST_PART = 4;

/** Who owes a mark in a column, and whether all but a few have theirs. Until then their teacher is still typing. */
function readColumn({
  column,
  students,
}: {
  column: GradeColumn;
  students: readonly GradeStudent[];
}): { isTyped: boolean; missing: GradeStudent[] } {
  const listIn = (state: "given" | "missing") =>
    students.filter(({ cells, hasLeft }) => !hasLeft && cells[column.id]?.state === state);

  const [given, missing] = [listIn("given"), listIn("missing")];
  const few = Math.max(FEW, (given.length + missing.length) / MOST_PART);

  return { isTyped: missing.length === 0 || (given.length > 0 && missing.length <= few), missing };
}

/**
 * Students who owe a mark in a column a teacher fills by hand, and whom nobody asked for it yet. Asked any sooner,
 * they'd be asked for what's already on the teacher's desk.
 */
export function findToAsk({
  columns,
  students,
}: {
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
}): { column: GradeColumn; students: GradeStudent[] } | null {
  return (
    columns
      .filter(({ kind }) => kind === "byHand")
      .map((column) => {
        const { isTyped, missing } = readColumn({ column, students });

        return {
          column,
          students: isTyped ? missing.filter(({ cells }) => !cells[column.id]?.isAsked) : [],
        };
      })
      .find((asked) => asked.students.length > 0) ?? null
  );
}

/** What a child does is written in words there, and nothing is ever marked. */
export function hasOnlyComments({ scales }: Pick<SeenGrades, "scales">): boolean {
  return Object.values(scales).every(({ kind }) => kind === "comment");
}

/** Whether a term has anything to grade, or a result it came with. What a teacher wrote about somebody is no grade. */
export function hasGrades({
  columns,
  students,
  term,
}: {
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
  term: SeenGrades["terms"][number];
}): boolean {
  return (
    columns.length > 0 || students.some(({ terms }) => typeof terms[term.key]?.value === "number")
  );
}

/** Whether anybody has a grade in a term yet. Something added to grade a minute ago is only where grades will go. */
export function isGraded({
  columns,
  students,
  term,
}: {
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
  term: SeenGrades["terms"][number];
}): boolean {
  return students.some(
    ({ cells, terms }) =>
      typeof terms[term.key]?.value === "number" ||
      columns.some(({ id }) => cells[id]?.state === "given"),
  );
}

/** Whether all but a few of a term's grades are in, so its report cards are what comes next. */
export function isTermTyped({
  columns,
  students,
  term,
}: {
  columns: readonly GradeColumn[];
  students: readonly GradeStudent[];
  term: SeenGrades["terms"][number];
}): boolean {
  return (
    isGraded({ columns, students, term }) &&
    columns.every((column) => readColumn({ column, students }).isTyped)
  );
}

export function hasOverall({
  grades,
  students,
  columns,
  term,
}: {
  grades: SeenGrades;
  students: readonly GradeStudent[];
  columns: readonly GradeColumn[];
  term: SeenGrades["terms"][number];
}) {
  // Where each skill has its own level, there's nothing for them to add up to.
  const addsUp = !isAllBySkill(grades) || columns.some(({ weight }) => weight > 0);

  // Before the first mark there's only the class.
  return (
    addsUp &&
    (columns.length > 0 ||
      students.some(({ terms }) => {
        const own = terms[term.key];
        return own && (own.hasComment || own.value !== null);
      }))
  );
}
