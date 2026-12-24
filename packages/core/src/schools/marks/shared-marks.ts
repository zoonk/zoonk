import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { cellSchema } from "./cell-schema";
import { type PaperFacts, paperFactsSchema } from "./paper-facts";
import { getFamilyTime } from "./plan-sharing";
import { readMarkBook } from "./read-mark-book";
import { isSharedWith, readSharedPaper } from "./read-shared-paper";
import { readWorkSays } from "./read-work-says";
import { isHeldBack } from "./report-card";

const partSchema = z.object({ cell: cellSchema, title: z.string(), weight: z.number() });

const subjectSchema = z
  .object({
    comment: z.string().nullable(),
    id: z.string(),
    key: z.string(),
    name: localizedSchema,
    parts: z.array(partSchema),
    value: z.number().nullable(),
  })
  .meta({ id: "SharedSubject" });

export const sharedSchema = z.object({
  /** A young student's year says something their teacher tells them first, so it isn't on their page. */
  isYearForTeacher: z.boolean(),
  /** What their official paper is made of, with the shared terms alone. */
  paper: paperFactsSchema,
  scale: scaleSchema.nullable(),
  /** The newest first: how each term of each subject was made. */
  terms: z.array(
    z
      .object({ key: z.string(), name: localizedSchema, subjects: z.array(subjectSchema) })
      .meta({ id: "SharedTerm" }),
  ),
  /** Tests whose results are out, the newest first. */
  tests: z.array(
    z
      .object({
        assignmentId: z.string(),
        outOf: z.number(),
        points: z.number(),
        subjectKey: z.string(),
        title: z.string(),
      })
      .meta({ id: "SharedTest" }),
  ),
});

export type SharedMarks = z.output<typeof sharedSchema>;

/** Under this age nobody reads alone, on a screen, that they repeat the grade. */
const READS_IT_ALONE = 15;

function withoutYear(paper: PaperFacts): PaperFacts {
  return {
    ...paper,
    students: paper.students.map((student) => ({
      ...student,
      outcome: null,
      subjects: student.subjects.map((subject) => ({ ...subject, year: null })),
    })),
  };
}

/**
 * What a student sees of their own marks, and a family of its child's: only what a teacher shared, once its
 * hour came. The student's comes first. Null before anything was, and in a class nobody's in anymore.
 */
export const seeSharedMarks = defineSchoolRead({
  area: "marks",
  audiences: ["student", "family"],
  complete: async (seen) => {
    if (!seen) {
      return null;
    }

    const { paper, terms, ...shared } = seen;

    const [subjects, named] = await Promise.all([
      nameCourses(paper.subjects),
      Promise.all(
        terms.map(async (term) => ({ ...term, subjects: await nameCourses(term.subjects) })),
      ),
    ]);

    return { ...shared, paper: { ...paper, subjects }, terms: named };
  },
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeSharedMarks",
  output: sharedSchema.nullable(),
  run: async ({ actor, db, now, school }, { personId }) => {
    const enrollment = await db.enrollment.findFirst({
      orderBy: { startsOn: "desc" },
      where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
    });

    if (!enrollment) {
      return null;
    }

    const { classId } = enrollment;
    const isFamily = actor.audience === "family";
    const book = await readMarkBook({ classId, db, now, school });
    const student = book.students.find((one) => one.personId === personId);

    const isShown = isSharedWith({ audience: isFamily ? "family" : "student", now });

    const terms = book.rules.terms
      .map(({ key, name }) => ({
        key,
        name,
        subjects: book.subjects.flatMap((subject) => {
          const term = book.termOf(personId, { subjectKey: subject.key, termKey: key });

          return isShown(term)
            ? [
                {
                  comment: term.comment,
                  id: subject.id,
                  key: subject.key,
                  name: subject.name,
                  parts: term.parts.map(({ cell, column }) => ({
                    cell,
                    title: column.title,
                    weight: column.weight,
                  })),
                  value: term.value,
                },
              ]
            : [];
        }),
      }))
      .filter(({ subjects }) => subjects.length > 0)
      .toReversed();

    const asked = await db.assignment.findMany({
      orderBy: { resultsAt: "desc" },
      where: { classId, kind: "test", resultsAt: { lte: now } },
    });

    const work = await readWorkSays({ asked, db, now });
    const keys = new Map(book.subjects.map(({ id, key }) => [id, key]));

    const tests = asked
      .filter(({ resultsAt }) => resultsAt && (!isFamily || getFamilyTime(resultsAt) <= now))
      .flatMap((one) => {
        const says = work.says(enrollment.id, one);

        return says?.is === "scored"
          ? [
              {
                assignmentId: one.id,
                outOf: says.outOf,
                points: says.points,
                subjectKey: keys.get(one.classSubjectId) ?? "",
                title: one.title ?? "",
              },
            ]
          : [];
      });

    if (terms.length === 0 && tests.length === 0) {
      return null;
    }

    const paper = await readSharedPaper({ book, db, isShown, personId, school });

    const grade = book.rules.stages
      .flatMap(({ grades }) => grades)
      .find(({ key }) => key === student?.gradeKey);

    // A grade nobody gave an age counts as a young one.
    const isYearForTeacher =
      !isFamily &&
      (grade?.age ?? 0) < READS_IT_ALONE &&
      paper.students.some((one) => isHeldBack(one));

    return {
      isYearForTeacher,
      paper: isYearForTeacher ? withoutYear(paper) : paper,
      scale: student?.scale ?? null,
      terms,
      tests,
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
