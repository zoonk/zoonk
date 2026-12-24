import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getAttendanceShare } from "../places/attendance";
import { localizedSchema, reportCardSchema, scaleSchema } from "../places/place-schema";
import { getWords } from "../places/place-words";
import { wordsSchema } from "../places/place-words-schema";
import { ruleFor } from "../places/rule-for";
import { findSchoolPlace } from "../schools/school-place";
import { type BookTerm } from "./book-term";
import {
  DECISIONS,
  type SavedYear,
  judgeYear,
  readSavedYears,
  readYearAttendance,
} from "./judge-year";
import { type MarkBook } from "./read-mark-book";

const termSchema = z.object({ comment: z.string().nullable(), value: z.number().nullable() });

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
export const paperFactsSchema = z.object({
  className: z.string(),
  crestUrl: z.string().nullable(),
  language: z.string(),
  languages: z.array(z.string()),
  place: z.string(),
  schoolName: z.string(),
  students: z.array(studentSchema),
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
  template: reportCardSchema,
  terms: z.array(z.object({ key: z.string(), name: localizedSchema })),
  words: wordsSchema,
  yearName: z.string(),
});

export type PaperFacts = z.output<typeof paperFactsSchema>;
export type PaperStudent = PaperFacts["students"][number];

/** How the year ended, or what a subject added up to, is there to read. */
export function hasYear({ outcome, subjects }: PaperStudent): boolean {
  return outcome !== null || subjects.some(({ year }) => year !== null);
}

/** They repeat the grade, or have something more to do before the next one: news a person gives first. */
export function isHeldBack({ outcome }: Pick<PaperStudent, "outcome">): boolean {
  return outcome !== null && outcome !== "passed" && outcome !== "passedByCouncil";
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
    className,
    crestUrl: school.crestUrl,
    language,
    languages: rules.languages,
    place: rules.place,
    schoolName: school.name,
    students: students.map((student) => {
      const { enrollmentId, gradeKey, hasLeft, name, personId, scale } = student;
      const count = attendance.allOf(personId);
      const passing = ruleFor({ grade: gradeKey, rules: rules.passing, stages: rules.stages });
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

      const result = isWhole ? judgeYear({ attendance, book, student }) : null;
      const calculated = saved?.calculated === "waiting" ? null : (saved?.calculated ?? null);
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
        // Where nobody is held back, saying that they passed says nothing.
        outcome: isWhole && passing?.kind !== "always" ? (decided ?? calculated) : null,
        personId,
        scale,
        subjects: subjects.map(({ id, key }, index) => {
          const own = attendance.ofSubject(personId, id);

          return {
            absences: own && own.excused + own.unexcused,
            id,
            terms: Object.fromEntries(
              (shownTerms[index] ?? [])
                .filter(({ term }) => term.where === "brought" || isShown(term))
                .map((one) => [one.key, { comment: one.term.comment, value: one.term.value }]),
            ),
            year: result?.subjects.find((one) => one.key === key)?.mark ?? null,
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
