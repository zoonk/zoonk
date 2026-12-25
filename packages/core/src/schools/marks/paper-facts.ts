import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getAttendanceShare } from "../places/attendance";
import { findPassing } from "../places/passing-rule";
import { type Scale, localizedSchema, reportCardSchema, scaleSchema } from "../places/place-schema";
import { getWords } from "../places/place-words";
import { wordsSchema } from "../places/place-words-schema";
import { findSchoolPlace } from "../schools/school-place";
import { findColumnScale } from "./book-cell";
import { type BookTerm } from "./book-term";
import { type ColumnKind } from "./cell";
import { type Contribution } from "./closed-term";
import {
  DECISIONS,
  type SavedYear,
  judgeYear,
  readSavedYears,
  readYearAttendance,
} from "./judge-year";
import { type MarkBook } from "./read-mark-book";

const lineSchema = z.object({
  isHabit: z.boolean(),
  /** What it's called when the same one comes back in another term. */
  line: z.string(),
  title: z.string(),
  /** A level's key. Null for one they weren't marked on. */
  value: z.union([z.number(), z.string()]).nullable(),
});

const termSchema = z.object({
  comment: z.string().nullable(),
  /** The grade it was earned in, whose scale it's on. */
  gradeKey: z.string(),
  /** Each skill and habit with a level of its own. Nothing is made of them. */
  lines: z.array(lineSchema),
  value: z.number().nullable(),
});

const studentSchema = z.object({
  /** Days, sessions or lessons missed in the year. Null where nobody took attendance. */
  absences: z.int().nullable(),
  attendance: z.number().nullable(),
  enrollmentId: z.string(),
  gradeName: localizedSchema.nullable(),
  hasLeft: z.boolean(),
  name: z.string(),
  /** How the year ended, once it was closed. */
  outcome: z.enum([...DECISIONS, "credits", "plan", "passedByCouncil"]).nullable(),
  personId: z.string(),
  scale: scaleSchema.nullable(),
  subjects: z.array(
    z.object({
      absences: z.int().nullable(),
      id: z.string(),
      /** Only the terms that may be shown. */
      terms: z.record(z.string(), termSchema),
      /** The whole year's, with every term closed. */
      year: z.number().nullable(),
    }),
  ),
});

/** Everything a report card is made of, in any country. Which of it is printed is the place's own template. */
export const paperFactsSchema = z
  .object({
    className: z.string(),
    crestUrl: z.string().nullable(),
    /** By grade: what its habits of work are marked on. Empty where nobody marks any. */
    habitScales: z.record(z.string(), scaleSchema),
    language: z.string(),
    languages: z.array(z.string()),
    place: z.string(),
    /** By grade: these students' own, and the ones they earned a term in. */
    scales: z.record(z.string(), scaleSchema),
    schoolName: z.string(),
    students: z.array(studentSchema),
    subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
    template: reportCardSchema,
    terms: z.array(z.object({ key: z.string(), name: localizedSchema })),
    words: wordsSchema,
    yearName: z.string(),
  })
  .meta({ id: "PaperFacts" });

export type PaperFacts = z.output<typeof paperFactsSchema>;
export type PaperStudent = PaperFacts["students"][number];

/**
 * Each skill and habit once. Whoever changed class in the term may have the same one from two teachers: a report
 * says how they are at its end, so it's the last class that gave them a level, whichever way it went.
 */
function listLines(
  parts: readonly Contribution[],
  /** Theirs of the year, the first one first. */
  places: readonly { id: string }[],
): z.output<typeof lineSchema>[] {
  const order = new Map(places.map(({ id }, index) => [id, index]));
  const placeOf = ({ enrollmentId }: Contribution) => order.get(enrollmentId) ?? -1;

  const lines = Map.groupBy(
    parts.filter(({ line }) => line !== null).toSorted((a, b) => placeOf(a) - placeOf(b)),
    ({ line }) => line ?? "",
  );

  return [...lines].flatMap(([line, own]) => {
    const said = own.findLast(({ cell }) => cell.value !== null) ?? own.at(-1);

    return said
      ? [{ isHabit: said.kind === "habit", line, title: said.title, value: said.cell.value }]
      : [];
  });
}

/** What every grade these students are in, or earned a term in this year, is marked on. */
export function listScales({ rules, students, subjects, termOf }: MarkBook): {
  habitScales: Record<string, Scale>;
  scales: Record<string, Scale>;
} {
  const gradeKeys = students.flatMap(({ gradeKey, personId }) => [
    gradeKey,
    ...subjects.flatMap(({ key: subjectKey }) =>
      rules.terms.map(({ key: termKey }) => termOf(personId, { subjectKey, termKey }).gradeKey),
    ),
  ]);

  const listOf = (kind: ColumnKind) =>
    Object.fromEntries(
      [...new Set(gradeKeys)].flatMap((gradeKey) => {
        const scale = findColumnScale(rules, { gradeKey }, kind);
        return scale ? [[gradeKey, scale]] : [];
      }),
    );

  return { habitScales: listOf("habit"), scales: listOf("byHand") };
}

/**
 * A class's report cards as facts, never as a drawing. `isShown` says which terms their reader may see: the
 * school prints what's closed, and a family reads what was shared with it by now.
 */
export async function readPaperFacts({
  book,
  db,
  isShown,
  isYearShown = () => true,
  personIds = null,
  school,
}: {
  book: MarkBook;
  db: SchoolsDb;
  isShown: (term: BookTerm) => boolean;
  /** How the year ended, and what it added up to, is shared after its last term and on its own. */
  isYearShown?: (year: SavedYear | null) => boolean;
  /** Everyone in the class when it's left out. */
  personIds?: readonly string[] | null;
  school: SchoolFacts;
}): Promise<PaperFacts> {
  const { className, rules, subjects, year } = book;
  const [language = "en"] = rules.languages;
  const students = book.students.filter(({ personId }) => personIds?.includes(personId) ?? true);
  const attendance = await readYearAttendance({ book, db });

  const years = await readSavedYears(
    db,
    students.map(({ enrollmentId }) => enrollmentId),
  );

  const grades = new Map(
    rules.stages.flatMap((stage) => stage.grades).map(({ key, name }) => [key, name]),
  );

  return {
    ...listScales(book),
    className,
    crestUrl: school.crestUrl,
    language,
    languages: rules.languages,
    place: rules.place,
    schoolName: school.name,
    students: students.map((student) => {
      const { enrollmentId, gradeKey, hasLeft, name, personId, scale } = student;
      const count = attendance.allOf(personId);
      const passing = findPassing({ grade: gradeKey, rules });
      const saved = years.get(enrollmentId) ?? null;

      const shownTerms = subjects.map(({ key }) =>
        rules.terms.map((term) => ({
          key: term.key,
          term: book.termOf(personId, { subjectKey: key, termKey: term.key }),
        })),
      );

      // A year's result says what each term added up to, so it waits for the last of them.
      const isWhole =
        isYearShown(saved) &&
        shownTerms.every((terms) =>
          terms.every(({ term }) => term.where !== "here" || isShown(term)),
        );

      const yearOf = () =>
        saved?.calculated ? saved.subjects : judgeYear({ attendance, book, student }).subjects;

      const ended = isWhole ? yearOf() : [];
      const calculated = saved?.calculated === "waiting" ? null : (saved?.calculated ?? null);

      // Where no mark holds anybody back, saying that they passed says nothing. Too many days missed still says a lot.
      const saysNothing = passing?.kind === "always" && calculated === "passed";

      // Sent to a second exam, they ended the year by its mark.
      // Someone who passes by the rules after all has nobody's word to thank for it.
      const decided =
        saved?.decided === "passed" && calculated !== "passed"
          ? ("passedByCouncil" as const)
          : null;

      return {
        absences: count && count.excused + count.unexcused,
        attendance: count && getAttendanceShare(count),
        enrollmentId,
        gradeName: grades.get(gradeKey) ?? null,
        hasLeft,
        name: name.full,
        outcome: isWhole && !saysNothing ? (decided ?? calculated) : null,
        personId,
        scale,
        subjects: subjects.map(({ id, key }, index) => {
          const own = attendance.ofSubject(personId, key);

          return {
            absences: own && own.excused + own.unexcused,
            id,
            terms: Object.fromEntries(
              (shownTerms[index] ?? [])
                .filter(({ term }) => term.where === "brought" || isShown(term))
                .map(({ key: termKey, term: { comment, gradeKey: earnedIn, parts, value } }) => [
                  termKey,
                  {
                    comment,
                    gradeKey: earnedIn,
                    lines: listLines(parts, book.placesOf(personId)),
                    value,
                  },
                ]),
            ),
            year: ended.find((one) => one.key === key)?.mark ?? null,
          };
        }),
      };
    }),
    subjects,
    template: rules.reportCard,
    terms: rules.terms.map(({ key, name }) => ({ key, name })),
    words: { ...getWords({ language, place: findSchoolPlace(school) }), ...rules.words[language] },
    yearName: year.name,
  };
}
