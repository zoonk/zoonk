import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { nameCourses } from "../classes/name-courses";
import { toDay } from "../day/day-date";
import { readTheirSubjects } from "../day/their-subjects";
import { findCurrentTerm } from "../marks/term-days";
import { yearRulesSchema } from "../places/year-schema";
import { diaryFactsSchema } from "./diary-schema";
import { readDiary } from "./read-diary";
import { WHOLE_YEAR } from "./whole-year";

const seenSchema = diaryFactsSchema.extend({
  classId: z.string(),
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
    /** A term's key, or `year` for all of them so far. The one it is now when it's left out. */
    term: z.string().optional(),
  }),
  name: "seeDiary",
  output: seenSchema.nullable(),
  run: async ({ actor, db, may, now, school }, { classId, classSubjectId, term: asked }) => {
    if (!may("see", "attendance")) {
      return null;
    }

    const isTheirs = await readTheirSubjects({ classId, db, now, personId: actor.personId });

    const { subjects, year } = await db.schoolClass.findUniqueOrThrow({
      select: { subjects: { select: { id: true } }, year: { select: { rules: true } } },
      where: { id: classId },
    });

    const theirs = subjects.flatMap(({ id }) => (isTheirs(id) ? [id] : []));

    if (classSubjectId && !theirs.includes(classSubjectId)) {
      return null;
    }

    const { terms } = yearRulesSchema.parse(year.rules);
    const today = toDay(getSchoolDay({ now, timeZone: school.timeZone }));
    const term = asked ?? findCurrentTerm({ terms, today })?.key ?? WHOLE_YEAR;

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
      mayPrintAll: may("change", "classes"),
      mayTakeAttendance: may("change", "attendance"),
      schoolId: school.id,
      shownSubjectId: classSubjectId ?? null,
      shownTerm: term,
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
