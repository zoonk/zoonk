import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { nameCourses } from "../classes/name-courses";
import { readPlacesNow } from "../people/place-now";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { skillPointsSchema, withSkillNames } from "../tests/by-skill";
import { COLUMN_KINDS } from "./cell";
import { cellSchema } from "./cell-schema";
import { type PaperFacts, paperFactsSchema } from "./paper-facts";
import { readShared } from "./read-shared";
import { isHeldBack } from "./report-card";

const partSchema = z
  .object({
    cell: cellSchema,
    /** The column it's in. */
    id: z.string(),
    /** A habit's level is on its own scale in `paper`. */
    kind: z.enum(COLUMN_KINDS),
    title: z.string(),
    weight: z.number(),
  })
  .meta({ id: "SharedPart" });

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
  schoolId: z.string(),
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
        /** The same points by what its questions ask for, in the test's own order. */
        skills: z.array(skillPointsSchema),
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
 * What reached one of them by now, for a page and for the paper made of it, so neither ever says more than the other. It
 * doesn't ask who may see it.
 */
export async function readSharedMarks({
  audience,
  db,
  now,
  personId,
  school,
}: {
  audience: "family" | "student";
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}) {
  const { groups, own } = await readPlacesNow(db, { now, personId, school });

  if (!own) {
    return null;
  }

  const shared = await readShared({ audience, db, groups, now, place: own, school });

  if (!shared) {
    return null;
  }

  const { paper, stages, student, terms, tests } = shared;

  const grade = stages.flatMap(({ grades }) => grades).find(({ key }) => key === student?.gradeKey);

  // A grade nobody gave an age counts as a young one.
  const isYearForTeacher =
    audience === "student" &&
    (grade?.age ?? 0) < READS_IT_ALONE &&
    paper.students.some((one) => isHeldBack(one));

  return {
    isYearForTeacher,
    paper: isYearForTeacher ? withoutYear(paper) : paper,
    scale: student?.scale ?? null,
    schoolId: school.id,
    terms,
    tests,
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

    const { paper, terms, tests, ...shared } = seen;
    const asked = tests.flatMap(({ skills }) => skills.map(({ skill }) => skill?.id));

    const [names, subjects, named] = await Promise.all([
      getSkillNameRows(toIdKey(asked)),
      nameCourses(paper.subjects),
      Promise.all(
        terms.map(async (term) => ({ ...term, subjects: await nameCourses(term.subjects) })),
      ),
    ]);

    return {
      ...shared,
      paper: { ...paper, subjects },
      terms: named,
      tests: tests.map((test) => ({ ...test, skills: withSkillNames(test.skills, names) })),
    };
  },
  input: z.strictObject({ personId: uuidSchema() }),
  isOnPhone: true,
  name: "seeSharedMarks",
  output: sharedSchema.nullable(),
  run: ({ actor, db, now, school }, { personId }) =>
    readSharedMarks({
      audience: actor.audience === "family" ? "family" : "student",
      db,
      now,
      personId,
      school,
    }),
  target: ({ personId }) => ({ person: personId }),
});
