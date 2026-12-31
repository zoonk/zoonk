import { uuidSchema } from "@zoonk/utils/uuid-schema";
import "server-only";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { isForGrownUps } from "../places/grown-ups";
import { holdYearEnds } from "./hold-class-year";
import { isTermClosed, saveResult } from "./hold-subject";
import { type SavedYear, readYearEnds, toClosedYear } from "./judge-year";
import { paperFactsSchema } from "./paper-facts";
import { planSharing, sharingSchema, showSharing, showShown, shownSchema } from "./plan-sharing";
import { readClassPapers } from "./read-class-papers";
import { isHeldBack } from "./report-card";
import { readYearLeft, yearLeftSchema } from "./year-left";

const ofClass = z.strictObject({ classId: uuidSchema() });
const wholeClass = ({ classId }: { classId: string }) => ({ wholeClass: classId });

/** The first hour a class sees its year. One put right since comes out at an hour of its own. */
function findShown({ now, years }: { now: Date; years: readonly SavedYear[] }) {
  const times = years
    .filter(({ calculated }) => calculated !== null)
    .map(({ studentSeesAt }) => studentSeesAt);

  const [first] = times
    .filter((time) => time !== null)
    .toSorted((a, b) => a.getTime() - b.getTime());

  return first && times.every(Boolean) ? showShown({ now, studentSeesAt: first }) : null;
}

/** Every report card of a class, with what's left before its year can be closed. */
export const seePapers = defineSchoolRead({
  area: "marks",
  complete: async ({ facts, ...seen }) => ({
    ...seen,
    facts: { ...facts, subjects: await nameCourses(facts.subjects) },
  }),
  input: ofClass,
  name: "seePapers",
  output: z.object({
    classId: z.string(),
    /** The terms every subject has closed. */
    closedTerms: z.array(z.string()),
    facts: paperFactsSchema,
    /** Every class of the school prints from here. */
    mayPrintAll: z.boolean(),
    nextSharing: sharingSchema,
    schoolId: z.string(),
    sharesWithFamilies: z.boolean(),
    timeZone: z.string(),
    year: z.object({
      isClosed: z.boolean(),
      /** What it still waits for, for whoever may close it, from its last week on. */
      left: yearLeftSchema.nullable(),
      mayClose: z.boolean(),
      /** When students and then families see how it ended. Null while somebody's closed year isn't shared. */
      shown: shownSchema.nullable(),
      /** Students whose year people decide together. */
      toDecide: z.int(),
      /** By enrollment: who repeats the grade or has more to do, and hasn't seen it yet. */
      toTalkTo: z.array(z.string()),
      /** Students with a term, a second exam or their attendance still missing. */
      waiting: z.int(),
    }),
  }),
  run: async ({ db, may, now, school }, { classId }) => {
    const { book, facts } = await readClassPapers({ classId, db, now, school });
    const { rules, subjects, year } = book;
    const ends = await readYearEnds({ book, db });

    const unseen = new Set(
      ends.flatMap(({ isClosed, saved, student }) =>
        isClosed && (!saved?.studentSeesAt || saved.studentSeesAt > now)
          ? [student.enrollmentId]
          : [],
      ),
    );

    const mayClose = year.state !== "closed" && may("change", "marks") && may("see", "results");

    return {
      classId,
      closedTerms: rules.terms.flatMap(({ key }) =>
        subjects.length > 0 &&
        subjects.every((subject) => isTermClosed({ book, subjectKey: subject.key, termKey: key }))
          ? [key]
          : [],
      ),
      facts,
      mayPrintAll: may("change", "classes"),
      nextSharing: showSharing(planSharing({ now, school }).studentSeesAt),
      schoolId: school.id,
      sharesWithFamilies: !isForGrownUps(school.settings.place),
      timeZone: school.timeZone,
      year: {
        isClosed: ends.length > 0 && ends.every(({ isClosed }) => isClosed),
        left: mayClose ? await readYearLeft({ book, db, ends, now }) : null,
        mayClose,
        shown: findShown({ now, years: ends.flatMap(({ saved }) => saved ?? []) }),
        toDecide: ends.filter(({ left }) => left === "decision").length,
        toTalkTo: facts.students.flatMap((student) =>
          unseen.has(student.enrollmentId) && isHeldBack(student) ? [student.enrollmentId] : [],
        ),
        waiting: ends.filter(({ left }) => left === "marks").length,
      },
    };
  },
  target: wholeClass,
});

/**
 * Writes down how each student of a class ended the year. The rules suggest it and a person closes it, once
 * nothing is missing and whoever the teachers had to decide about was decided.
 */
export const closeClassYear = defineSchoolChange({
  alsoChanges: ["people", "results"],
  area: "marks",
  input: ofClass,
  name: "closeClassYear",
  output: z.object({}),
  run: async ({ db, may, now, school }, { classId }) => {
    const ends = await holdYearEnds({ classId, db, may, now, school });
    // One that's closed changes only with a reason, and never by closing the class again.
    const open = ends.filter(({ isClosed }) => !isClosed);

    if (open.length === 0) {
      return refuse("termClosed");
    }

    if (open.some(({ left }) => left === "decision")) {
      return refuse("toDecide");
    }

    if (open.some(({ left }) => left === "marks")) {
      return refuse("missing");
    }

    for (const { result, student } of open) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await saveResult(db, {
        classId,
        data: { calculated: toClosedYear(result), closedAt: now },
        place: { classSubjectId: null, enrollmentId: student.enrollmentId, termKey: null },
      });
    }

    const count = (outcome: string) =>
      open.filter(({ result }) => result.outcome === outcome).length;

    return {
      after: { closed: open.length, failed: count("failed"), passed: count("passed") },
      before: null,
      output: {},
    };
  },
  target: wholeClass,
});
