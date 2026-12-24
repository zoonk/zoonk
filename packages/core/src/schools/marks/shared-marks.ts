import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { COLUMN_KINDS } from "./cell";
import { cellSchema } from "./cell-schema";
import { type PaperFacts, paperFactsSchema } from "./paper-facts";
import { readShared } from "./read-shared";
import { isHeldBack } from "./report-card";

const partSchema = z.object({
  cell: cellSchema,
  /** The column it's in. */
  id: z.string(),
  /** A habit's level is on its own scale in `paper`. */
  kind: z.enum(COLUMN_KINDS),
  title: z.string(),
  weight: z.number(),
});

const subjectSchema = z
  .object({
    comment: z.string().nullable(),
    /** The grade it was earned in, whose scale in `paper` it's on. */
    gradeKey: z.string(),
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

    const isFamily = actor.audience === "family";
    const audience = isFamily ? "family" : "student";
    const shared = await readShared({ audience, db, now, place: enrollment, school });

    if (!shared) {
      return null;
    }

    const { paper, stages, student, terms, tests } = shared;

    const grade = stages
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
