import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type CountedAttendance, readAttendanceCounts } from "../attendance/count-attendance";
import { type AttendanceCount } from "../places/attendance";
import { type MarkValue, isMarked, toMarkValue } from "../places/scale-values";
import { ELSEWHERE, MISSED } from "../places/subject-mark";
import { type SubjectYear, type YearResult } from "../places/year-outcome";
import { getYearResult } from "../places/year-result";
import { type BookSubject } from "./book-rows";
import { type BookTerm } from "./book-term";
import { type BookStudent, type MarkBook } from "./read-mark-book";

/** What people who sat together may say of a year the rules left open. */
export const DECISIONS = ["failed", "passed", "recovery"] as const;

const decidedSchema = z.object({ outcome: z.enum(DECISIONS) });

const OUTCOMES = ["credits", "failed", "passed", "plan", "recovery", "waiting"] as const;
const calculatedSchema = z.object({ outcome: z.enum(OUTCOMES) });

type YearDecision = z.infer<typeof decidedSchema>["outcome"];

export type SavedYear = {
  /** What the rules said when the year was closed. Null before that. */
  calculated: (typeof OUTCOMES)[number] | null;
  decided: YearDecision | null;
  /** Their family sees it after them. Both are null until the class's year is shared. */
  familySeesAt: Date | null;
  id: string;
  present: string[];
  studentSeesAt: Date | null;
  why: string | null;
};

/** The class's rows for the whole year, by enrollment. */
export async function readSavedYears(
  db: SchoolsDb,
  enrollmentIds: readonly string[],
): Promise<Map<string, SavedYear>> {
  const rows = await db.termResult.findMany({
    where: { classSubjectId: null, enrollmentId: { in: [...enrollmentIds] }, termKey: null },
  });

  return new Map(
    rows.map(({ calculated, decided, enrollmentId, id, ...row }) => [
      enrollmentId,
      {
        calculated: calculatedSchema.safeParse(calculated).data?.outcome ?? null,
        decided: decidedSchema.safeParse(decided).data?.outcome ?? null,
        familySeesAt: row.familySeesAt,
        id,
        present: row.present,
        studentSeesAt: row.studentSeesAt,
        why: row.why,
      },
    ]),
  );
}

/** What goes on record for a year that's closed. */
export function toClosedYear({ because, outcome, subjects }: YearResult) {
  return { because, outcome, subjects };
}

function addCounts(counts: readonly AttendanceCount[]): AttendanceCount | null {
  const sum = (key: keyof AttendanceCount) =>
    counts.reduce((total, count) => total + count[key], 0);

  return counts.length === 0
    ? null
    : {
        excused: sum("excused"),
        expected: sum("expected"),
        late: sum("late"),
        leftOut: sum("leftOut"),
        unexcused: sum("unexcused"),
      };
}

/** Attendance of a year, whichever of its classes a student was in. */
export async function readYearAttendance({
  book,
  db,
  until,
}: {
  book: MarkBook;
  db: SchoolsDb;
  until?: string | null;
}) {
  const counts = await readAttendanceCounts({
    classIds: book.classIds,
    db,
    rules: book.rules,
    until,
  });

  const countsOf = (personId: string): CountedAttendance[] =>
    book.enrollmentsOf(personId).flatMap((id) => counts.get(id) ?? []);

  return {
    allOf: (personId: string) => addCounts(countsOf(personId).map(({ all }) => all)),
    ofSubject: (personId: string, classSubjectId: string) =>
      addCounts(countsOf(personId).flatMap(({ bySubject }) => bySubject.get(classSubjectId) ?? [])),
  };
}

export type YearAttendance = Awaited<ReturnType<typeof readYearAttendance>>;

/** What a year's result reads of a term: nothing until it's closed. */
function toYearTerm({ closedAt, value, where }: BookTerm, { scale }: BookStudent): MarkValue {
  // A term closed with nothing marked in it counts as little as one spent at another school.
  if (where === "elsewhere" || (closedAt && value === null)) {
    return ELSEWHERE;
  }

  return value !== null && isMarked(scale) && (closedAt || where === "brought")
    ? toMarkValue({ scale, value })
    : null;
}

/** Where a student's year stands by its own rules, from the terms that are closed. */
export function judgeYear({
  attendance,
  book,
  student,
  subjects = book.subjects,
}: {
  attendance: YearAttendance;
  book: MarkBook;
  student: BookStudent;
  /** For one subject alone. The whole class's when it's left out. */
  subjects?: readonly BookSubject[];
}): YearResult {
  const { personId } = student;

  const years = subjects.map(({ id, key }): SubjectYear => {
    const recovery = book.recoveryOf(personId, key);

    return {
      attendance: attendance.ofSubject(personId, id) ?? undefined,
      key,
      recovery: recovery?.state === "excused" ? MISSED : (recovery?.value ?? null),
      terms: Object.fromEntries(
        book.rules.terms.map((term) => [
          term.key,
          toYearTerm(book.termOf(personId, { subjectKey: key, termKey: term.key }), student),
        ]),
      ),
    };
  });

  const marked = years.filter(({ terms }) =>
    Object.values(terms).some((value) => value !== ELSEWHERE),
  );

  return getYearResult({
    attendance: attendance.allOf(personId),
    grade: student.gradeKey,
    rules: book.rules,
    subjects: marked.length > 0 ? marked : years,
  });
}

/** What keeps a student's year from being closed: a mark or a count, or people deciding together. */
type Left = "decision" | "marks" | null;

function findLeft({ councilMayDecide, outcome }: YearResult, decided: YearDecision | null): Left {
  if (decided === "passed" || decided === "failed") {
    return null;
  }

  if (outcome === "failed" && councilMayDecide) {
    return "decision";
  }

  return outcome === "waiting" || outcome === "recovery" ? "marks" : null;
}

/** Where the year stands for everyone still in the class. */
export async function readYearEnds({ book, db }: { book: MarkBook; db: SchoolsDb }) {
  const attendance = await readYearAttendance({ book, db });
  const here = book.students.filter(({ hasLeft }) => !hasLeft);

  const years = await readSavedYears(
    db,
    here.map(({ enrollmentId }) => enrollmentId),
  );

  return here.map((student) => {
    const result = judgeYear({ attendance, book, student });
    const saved = years.get(student.enrollmentId) ?? null;

    return {
      attendance: attendance.allOf(student.personId),
      isClosed: Boolean(saved?.calculated),
      left: findLeft(result, saved?.decided ?? null),
      result,
      saved,
      student,
    };
  });
}
