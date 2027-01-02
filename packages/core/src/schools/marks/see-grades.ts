import { uuidSchema } from "@zoonk/utils/uuid-schema";
import "server-only";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { nameCourse } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { readTheirSubjects } from "../day/their-subjects";
import { NOT_ON_A_PATH } from "../paths/path-shape";
import { isForGrownUps } from "../places/grown-ups";
import { findPassing } from "../places/passing-rule";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { hasLessons } from "../plans/school-plan";
import { findSchoolPlace } from "../schools/school-place";
import { assignmentKindSchema } from "../work/assignment-kind";
import { toSchoolDay } from "../work/given-rows";
import { COLUMN_KINDS, type Cell } from "./cell";
import { cellSchema } from "./cell-schema";
import { judgeYear, readSavedYears, readYearAttendance, waitsForAttendance } from "./judge-year";
import { HOMEWORK_KINDS } from "./mark-columns";
import { listOpenTests, openTestSchema } from "./open-tests";
import { listScales } from "./paper-facts";
import { planSharing, sharingSchema, showSharing, showShown, shownSchema } from "./plan-sharing";
import { type BookStudent, type MarkBook, readMarkBook } from "./read-mark-book";
import { canBeColumn } from "./read-work-says";
import { findPapers, findTerms } from "./sheet-around";
import { listSkillGrades } from "./skill-columns";
import { isTermEnding } from "./term-days";

const columnSchema = z.object({
  assignmentId: z.string().nullable(),
  id: z.string(),
  isRecovery: z.boolean(),
  kind: z.enum(COLUMN_KINDS),
  termKey: z.string(),
  title: z.string(),
  weight: z.number(),
});

const partSchema = z.object({
  cell: cellSchema,
  /** The column it's in. */
  id: z.string(),
  kind: z.enum(COLUMN_KINDS),
  title: z.string(),
  weight: z.number(),
});

const studentTermSchema = z.object({
  /** Marks from another class this student was in this year, which count too. */
  fromBefore: z.array(partSchema),
  /** The grade it's earned in, whose scale it's on. */
  gradeKey: z.string(),
  hasComment: z.boolean(),
  /** Closed for them, in this class or in the one they moved to. */
  isClosed: z.boolean(),
  isOurs: z.boolean(),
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
    z.object({ id: z.string(), kind: assignmentKindSchema, title: z.string().nullable() }),
  ),
  /** By grade: what its habits of work are marked on. Empty where nobody marks any. */
  habitScales: z.record(z.string(), scaleSchema),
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
  }),
  /** No year ends here without attendance, and nobody took any of somebody in the class. */
  needsAttendance: z.boolean(),
  nextSharing: sharingSchema,
  /**
   * What the class's report cards are, for whoever has the whole of it: some to print, or in the year's last week
   * only what's left before it's closed. Null while there's nothing.
   */
  papers: z.enum(["left", "print"]).nullable(),
  /** By grade: these students' own, and the ones they earned a term in. */
  scales: z.record(z.string(), scaleSchema),
  sharesWithFamilies: z.boolean(),
  shownTerm: z.string(),
  /** Of these students' grades, those with a level for each official skill and none for the subject. */
  skillGrades: z.array(z.string()),
  students: z.array(
    z.object({
      cells: z.record(z.string(), cellSchema),
      enrollmentId: z.string(),
      gradeKey: z.string(),
      hasLeft: z.boolean(),
      name: shownNameSchema,
      /** Theirs in the class. Null where schools keep their lists by name. */
      number: z.int().nullable(),
      personId: z.string(),
      terms: z.record(z.string(), studentTermSchema),
      year: z.object({ outcome: z.enum(YEAR_OUTCOMES), value: z.number().nullable() }).nullable(),
    }),
  ),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  terms: z.array(
    z.object({
      /** Null while somebody's is still open, such as one who came after the others' was closed. */
      closedOn: z.iso.date().nullable(),
      /** Closed for somebody, so its columns stay as they are. */
      hasClosed: z.boolean(),
      isEnding: z.boolean(),
      key: z.string(),
      name: localizedSchema,
      /** In its last week, tests that somebody can still add to, which it waits for. */
      openTests: z.array(openTestSchema),
      /** When students see it, and when families do. */
      shown: shownSchema.nullable(),
      weight: z.number(),
    }),
  ),
  timeZone: z.string(),
  /** An earlier term with marks that nobody closed. Null for whoever can't, or when there's none. */
  waitingTerm: z.string().nullable(),
});

export type SeenGrades = z.output<typeof gradesSchema>;

async function toShownTerm({
  book,
  db,
  now,
  subjectKey,
  term,
  timeZone,
}: {
  book: MarkBook;
  db: SchoolsDb;
  now: Date;
  subjectKey: string;
  term: MarkBook["rules"]["terms"][number];
  timeZone: string;
}) {
  const ours = book.students
    .map(({ personId }) => book.termOf(personId, { subjectKey, termKey: term.key }))
    .filter(({ isOurs, where }) => isOurs && where === "here");

  const closed = ours.find(({ closedAt }) => closedAt)?.closedAt ?? null;
  const hours = ours.filter(({ closedAt }) => closedAt).map((one) => one.studentSeesAt);
  // Shared once everybody's is: whoever's was closed after the others' still waits for it.
  const studentSeesAt = hours.every(Boolean) ? (hours[0] ?? null) : null;
  const isWhole = ours.every(({ closedAt }) => closedAt !== null);
  const isEnding = isTermEnding({ term, today: book.today });

  return {
    closedOn: closed && isWhole ? toSchoolDay(closed, timeZone) : null,
    hasClosed: closed !== null,
    isEnding,
    key: term.key,
    name: term.name,
    openTests:
      isEnding && !isWhole
        ? await listOpenTests({ book, db, now, subjectKey, termKey: term.key })
        : [],
    shown: studentSeesAt && showShown({ now, studentSeesAt }),
    weight: term.weight,
  };
}

function toStudentTerms({
  book,
  student,
  subjectKey,
}: {
  book: MarkBook;
  student: BookStudent;
  subjectKey: string;
}) {
  const ownIds = new Set(book.columns.map(({ id }) => id));

  return Object.fromEntries(
    book.rules.terms.map(({ key }) => {
      const term = book.termOf(student.personId, { subjectKey, termKey: key });

      return [
        key,
        {
          fromBefore: term.parts
            .filter(({ columnId }) => !ownIds.has(columnId))
            .map(({ cell, columnId, kind, title, weight }) => ({
              cell,
              id: columnId,
              kind,
              title,
              weight,
            })),
          gradeKey: term.gradeKey,
          hasComment: term.comment !== null,
          isClosed: term.closedAt !== null,
          isOurs: term.isOurs,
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
  complete: nameCourse,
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
    const { columns, rules, students, year } = book;

    // None needs another, so they share a trip.
    const [terms, attendance, years, hasWholeClass, asked] = await Promise.all([
      Promise.all(
        rules.terms.map((term) =>
          toShownTerm({ book, db, now, subjectKey: subject.key, term, timeZone: school.timeZone }),
        ),
      ),
      readYearAttendance({ book, db }),
      readSavedYears(
        db,
        students.map(({ enrollmentId }) => enrollmentId),
      ),
      readTheirSubjects({
        area: "marks",
        classId: book.classId,
        db,
        now,
        personId: actor.personId,
        school,
      }),
      db.query.assignments.findMany({
        columns: { id: true, kind: true, rules: true, title: true },
        orderBy: { createdAt: "desc" },
        where: { ...NOT_ON_A_PATH, classSubjectId, columns: false, givenById: { isNotNull: true } },
      }),
    ]);

    const isByNumber = findSchoolPlace(school).rollOrder === "number";
    const isOpen = year.state !== "closed";
    const mayMark = isOpen && may("change", "marks");
    const { shown, waitingTerm } = await findTerms({ book, db, mayMark, subjectKey: subject.key });
    const mayClose = mayMark && may("see", "results") && terms.at(-1)?.isEnding === true;

    const cellsOf = ({ enrollmentId }: BookStudent) =>
      Object.fromEntries(
        columns.flatMap((column): [string, Cell][] => {
          const part = book.partOf(enrollmentId, column.id);
          return part ? [[column.id, part.cell]] : [];
        }),
      );

    return {
      ...listScales(book),
      classId: book.classId,
      className: book.className,
      classSubjectId,
      columns,
      couldCount: asked.filter((one) => canBeColumn(one)),
      hasComments: rules.reportCard.shows.includes("comment"),
      hasHomework: asked.some(({ kind }) => HOMEWORK_KINDS.some((one) => one === kind)),
      hasRecovery: students.some(({ gradeKey: grade }) => {
        const passing = findPassing({ grade, rules });
        return passing?.kind === "marks" && passing.recovery !== undefined;
      }),
      languages: rules.languages,
      may: {
        changeClosed: mayMark && may("see", "results"),
        changeMarks: mayMark,
        // Asking for what's missing puts it on a student's screen.
        giveWork: mayMark && hasLessons(school.plan) && may("change", "work"),
      },
      needsAttendance: students.some(
        (student) =>
          !student.hasLeft &&
          !years.get(student.enrollmentId)?.calculated &&
          waitsForAttendance(judgeYear({ attendance, book, student })),
      ),
      nextSharing: showSharing(planSharing({ now, school }).studentSeesAt),
      papers: hasWholeClass("") ? await findPapers({ classId: book.classId, db, mayClose }) : null,
      sharesWithFamilies: !isForGrownUps(school.settings.place),
      shownTerm: shown?.key ?? "",
      skillGrades: listSkillGrades(book),
      students: students.map((student) => {
        const saved = years
          .get(student.enrollmentId)
          ?.subjects.find(({ key }) => key === subject.key);

        const own = saved ?? judgeYear({ attendance, book, student }).subjects[0];

        return {
          cells: cellsOf(student),
          enrollmentId: student.enrollmentId,
          gradeKey: student.gradeKey,
          hasLeft: student.hasLeft,
          name: student.name,
          number: isByNumber ? student.number : null,
          personId: student.personId,
          terms: toStudentTerms({ book, student, subjectKey: subject.key }),
          year: own ? { outcome: own.outcome, value: own.mark } : null,
        };
      }),
      subjectKey: subject.key,
      subjectName: subject.name,
      terms,
      timeZone: school.timeZone,
      waitingTerm,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
