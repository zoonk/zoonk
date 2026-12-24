import "server-only";
import { AssignmentKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { shownNameSchema } from "../day/see-class";
import { readTheirSubjects } from "../day/their-subjects";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { toSchoolDay } from "../work/given-rows";
import { CELL_STATES, COLUMN_KINDS, type Cell } from "./cell";
import { judgeYear, readYearAttendance } from "./judge-year";
import { HOMEWORK_KINDS } from "./mark-columns";
import { type BookStudent, type MarkBook, readMarkBook } from "./read-mark-book";
import { canBeColumn } from "./read-work-says";
import { findCurrentTerm, isTermEnding } from "./term-days";

export const cellSchema = z.object({
  from: z.object({ outOf: z.number(), points: z.number() }).nullable(),
  isAsked: z.boolean(),
  isTyped: z.boolean(),
  state: z.enum(CELL_STATES),
  value: z.union([z.number(), z.string()]).nullable(),
});

const columnSchema = z.object({
  assignmentId: z.string().nullable(),
  id: z.string(),
  isRecovery: z.boolean(),
  kind: z.enum(COLUMN_KINDS),
  termKey: z.string(),
  title: z.string(),
  weight: z.number(),
});

const partSchema = z.object({ cell: cellSchema, title: z.string(), weight: z.number() });

const studentTermSchema = z.object({
  /** Marks from another class this student was in this year, which count too. */
  fromBefore: z.array(partSchema),
  hasComment: z.boolean(),
  /** Of the marks they owe, how many aren't there. */
  missing: z.int(),
  value: z.number().nullable(),
  where: z.enum(["brought", "elsewhere", "here"]),
});

const YEAR_OUTCOMES = ["failed", "passed", "plan", "recovery", "waiting"] as const;

const gradesSchema = z.object({
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string(),
  columns: z.array(columnSchema),
  /** Work of this subject that could be a column and isn't yet. */
  couldCount: z.array(
    z.object({ id: z.string(), kind: z.enum(AssignmentKind), title: z.string().nullable() }),
  ),
  /** A report here has the teacher's own words. */
  hasComments: z.boolean(),
  /** The class was given work, so how much of it each student did can be a column. */
  hasHomework: z.boolean(),
  /** Whether a second exam after the year exists here. */
  hasRecovery: z.boolean(),
  languages: z.array(z.string()),
  may: z.object({
    /** Marks of a term that's closed, with a reason. */
    changeClosed: z.boolean(),
    changeMarks: z.boolean(),
    giveWork: z.boolean(),
    seePapers: z.boolean(),
  }),
  scales: z.record(z.string(), scaleSchema),
  shownTerm: z.string(),
  students: z.array(
    z.object({
      cells: z.record(z.string(), cellSchema),
      enrollmentId: z.string(),
      gradeKey: z.string(),
      hasLeft: z.boolean(),
      name: shownNameSchema,
      personId: z.string(),
      terms: z.record(z.string(), studentTermSchema),
      year: z.object({ outcome: z.enum(YEAR_OUTCOMES), value: z.number().nullable() }).nullable(),
    }),
  ),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  terms: z.array(
    z.object({
      closedOn: z.iso.date().nullable(),
      isEnding: z.boolean(),
      key: z.string(),
      name: localizedSchema,
      /** When students see it, and when families do. */
      shown: z
        .object({ familySeesAt: z.iso.datetime(), studentSeesAt: z.iso.datetime() })
        .nullable(),
      weight: z.number(),
    }),
  ),
  timeZone: z.string(),
});

export type SeenGrades = z.output<typeof gradesSchema>;

function toShownTerm({
  book,
  subjectKey,
  term,
  timeZone,
}: {
  book: MarkBook;
  subjectKey: string;
  term: MarkBook["rules"]["terms"][number];
  timeZone: string;
}) {
  const saved = book.students.flatMap(
    ({ enrollmentId }) => book.savedOf({ enrollmentId, subjectKey, termKey: term.key }) ?? [],
  );

  const closed = saved.find(({ closedAt }) => closedAt)?.closedAt ?? null;
  const { familySeesAt, studentSeesAt } = saved.find((one) => one.studentSeesAt) ?? {};

  return {
    closedOn: closed && toSchoolDay(closed, timeZone),
    isEnding: isTermEnding({ term, today: book.today }),
    key: term.key,
    name: term.name,
    shown:
      studentSeesAt && familySeesAt
        ? { familySeesAt: familySeesAt.toISOString(), studentSeesAt: studentSeesAt.toISOString() }
        : null,
    weight: term.weight,
  };
}

function toStudentTerms({
  book,
  classSubjectId,
  student,
  subjectKey,
}: {
  book: MarkBook;
  classSubjectId: string;
  student: BookStudent;
  subjectKey: string;
}) {
  return Object.fromEntries(
    book.rules.terms.map(({ key }) => {
      const term = book.termOf(student.personId, { subjectKey, termKey: key });

      return [
        key,
        {
          fromBefore: term.parts
            .filter(({ column }) => column.classSubjectId !== classSubjectId)
            .map(({ cell, column }) => ({ cell, title: column.title, weight: column.weight })),
          hasComment: term.comment !== null,
          missing: term.missing,
          value: term.value,
          where: term.where,
        },
      ];
    }),
  );
}

/** A subject's marks for the whole year: every column, what each term adds up to and how it stands. */
export const seeGrades = defineSchoolRead({
  area: "marks",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeGrades",
  output: gradesSchema,
  run: async ({ actor, db, may, now, school, target }, { classSubjectId }) => {
    const book = await readMarkBook({
      classId: target.classId ?? "",
      classSubjectIds: [classSubjectId],
      db,
      now,
      school,
    });

    const [subject = { id: classSubjectId, key: "", name: {} }] = book.subjects;
    const { columns, rules, students, today, year } = book;
    const attendance = await readYearAttendance({ book, db });
    const isOpen = year.state !== "closed";
    const mayMark = isOpen && may("change", "marks");
    const passing = ruleFor({ grade: book.grade, rules: rules.passing, stages: rules.stages });

    const hasWholeClass = await readTheirSubjects({
      classId: book.classId,
      db,
      now,
      personId: actor.personId,
    });

    const asked = await db.assignment.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, kind: true, rules: true, title: true },
      where: { classSubjectId, columns: { none: {} }, givenById: { not: null } },
    });

    const cellsOf = ({ enrollmentId }: BookStudent) =>
      Object.fromEntries(
        columns.flatMap((column): [string, Cell][] => {
          const cell = book.cellOf(enrollmentId, column.id);
          return cell ? [[column.id, cell]] : [];
        }),
      );

    return {
      classId: book.classId,
      className: book.className,
      classSubjectId,
      columns,
      couldCount: asked.flatMap(({ rules: made, ...one }) =>
        canBeColumn({ kind: one.kind, rules: made }) ? [one] : [],
      ),
      hasComments: rules.reportCard.shows.includes("comment"),
      hasHomework: asked.some(({ kind }) => HOMEWORK_KINDS.some((one) => one === kind)),
      hasRecovery: passing?.kind === "marks" && passing.recovery !== undefined,
      languages: rules.languages,
      may: {
        changeClosed: mayMark && may("see", "results"),
        changeMarks: mayMark,
        giveWork: mayMark && may("change", "work"),
        seePapers: hasWholeClass(""),
      },
      scales: Object.fromEntries(
        students.flatMap(({ gradeKey, scale }) => (scale ? [[gradeKey, scale]] : [])),
      ),
      shownTerm: findCurrentTerm({ terms: rules.terms, today })?.key ?? "",
      students: students.map((student) => {
        const result = judgeYear({ attendance, book, student });
        const [own] = result.subjects;

        return {
          cells: cellsOf(student),
          enrollmentId: student.enrollmentId,
          gradeKey: student.gradeKey,
          hasLeft: student.hasLeft,
          name: student.name,
          personId: student.personId,
          terms: toStudentTerms({ book, classSubjectId, student, subjectKey: subject.key }),
          year: own ? { outcome: own.outcome, value: own.mark } : null,
        };
      }),
      subjectKey: subject.key,
      subjectName: subject.name,
      terms: rules.terms.map((term) =>
        toShownTerm({ book, subjectKey: subject.key, term, timeZone: school.timeZone }),
      ),
      timeZone: school.timeZone,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
