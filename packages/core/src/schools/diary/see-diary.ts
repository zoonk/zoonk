import "server-only";
import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { type SchoolActor, defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { nameCourses } from "../classes/name-courses";
import { readTheirSubjects } from "../day/their-subjects";
import { findPrintedTerm } from "../marks/shown-term";
import { yearRulesSchema } from "../places/year-schema";
import { diaryFactsSchema } from "./diary-schema";
import { readDiary } from "./read-diary";
import { WHOLE_YEAR } from "./whole-year";

/** The subjects whose marks and attendance this person may both read. None where the school turned either off. */
async function readDiarySubjects({
  actor: { personId },
  may,
  ...asked
}: {
  actor: SchoolActor;
  classId: string;
  db: SchoolsDb;
  may: (action: SchoolAction, area: SchoolArea) => boolean;
  now: Date;
  school: SchoolFacts;
}): Promise<(classSubjectId: string) => boolean> {
  if (!may("see", "marks") || !may("see", "attendance")) {
    return () => false;
  }

  const hasMarks = await readTheirSubjects({ ...asked, area: "marks", personId });
  const hasAttendance = await readTheirSubjects({ ...asked, area: "attendance", personId });
  return (id) => hasMarks(id) && hasAttendance(id);
}

const seenSchema = diaryFactsSchema.extend({
  classId: z.string(),
  /** Its attendance leaves as a table too. */
  mayExport: z.boolean(),
  /** Every class of the school prints from here. */
  mayPrintAll: z.boolean(),
  mayTakeAttendance: z.boolean(),
  schoolId: z.string(),
  /** What the documents are about: one of the subjects, or every one of them when it's null. */
  shownSubjectId: z.string().nullable(),
  /** One term's key, or `year`. */
  shownTerm: z.string(),
});

/**
 * What a teacher hands in at the end of a term: who was there each day, what was taught and the marks. It holds
 * both the attendance and the marks, so it's null for somebody who may read only one of them.
 */
export const seeDiary = defineSchoolRead({
  area: "marks",
  complete: async (seen) => seen && { ...seen, subjects: await nameCourses(seen.subjects) },
  input: z.strictObject({
    classId: uuidSchema(),
    /** Every subject this person may read when it's left out. */
    classSubjectId: uuidSchema().optional(),
    /** A term's key, or `year` for all of them so far. The last one with anything in it when it's left out. */
    term: z.string().optional(),
  }),
  name: "seeDiary",
  output: seenSchema.nullable(),
  run: async ({ actor, db, may, now, school }, { classId, classSubjectId, term: asked }) => {
    const isTheirs = await readDiarySubjects({ actor, classId, db, may, now, school });

    const { subjects, year } = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: {},
        where: { id: classId },
        with: { subjects: { columns: { id: true } }, year: { columns: { rules: true } } },
      }),
    );

    const theirs = subjects.flatMap(({ id }) => (isTheirs(id) ? [id] : []));

    const hasNone = theirs.length === 0 && !isTheirs("");
    const isAnothers = classSubjectId !== undefined && !theirs.includes(classSubjectId);

    if (hasNone || isAnothers) {
      return null;
    }

    const { terms } = yearRulesSchema.parse(year.rules);
    const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));
    const term = asked ?? (await findPrintedTerm({ classId, db, terms, today }))?.key ?? WHOLE_YEAR;

    const facts = await readDiary({
      classId,
      classSubjectIds: theirs,
      db,
      now,
      onlySubjectId: classSubjectId ?? null,
      school,
      termKey: term === WHOLE_YEAR ? null : term,
    });

    return {
      ...facts,
      classId,
      mayExport: may("change", "exports"),
      mayPrintAll: may("change", "classes"),
      mayTakeAttendance: may("change", "attendance"),
      schoolId: school.id,
      shownSubjectId: classSubjectId ?? null,
      shownTerm: term,
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** Whether a class did anything its record can print, so nobody is sent to an empty paper. */
export const seeHasDiary = defineSchoolRead({
  area: "marks",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeHasDiary",
  output: z.object({ hasDiary: z.boolean() }),
  run: async ({ db, now, school }, { classId }) => {
    const { year } = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: {},
        where: { id: classId },
        with: { year: { columns: { rules: true } } },
      }),
    );

    const { terms } = yearRulesSchema.parse(year.rules);
    const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));
    return { hasDiary: (await findPrintedTerm({ classId, db, terms, today })) !== null };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** Whether every subject of a class may go in one file, before anything of it is read. */
export const seeDiaryToPrint = defineSchoolRead({
  area: "marks",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeDiaryToPrint",
  output: z.object({ mayPrint: z.boolean(), schoolId: z.string() }),
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const isTheirs = await readDiarySubjects({ actor, classId, db, may, now, school });
    return { mayPrint: isTheirs(""), schoolId: school.id };
  },
  target: ({ classId }) => ({ wholeClass: classId }),
});
