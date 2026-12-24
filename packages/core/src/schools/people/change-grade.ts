import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { haveOneScale } from "../marks/book-cell";
import { closedTermSchema } from "../marks/closed-term";
import { HABIT_COLUMN } from "../marks/mark-columns";
import { type YearRules } from "../places/year-schema";
import { getNextGrade } from "../years/move-up";
import { holdYears, readYear } from "../years/saved-year";
import { holdPerson } from "./enroll";

/**
 * A closed term stays on the scale of the grade it was earned in, so it's never in the way. A mark in a term
 * that's still open is read in the grade they're in, and on another scale an 8 out of 10 would be an 8 out of
 * 100.
 */
async function refuseWhatWouldTurn({
  db,
  enrollmentId,
  gradeKey,
  rules,
  was,
}: {
  db: SchoolsDb;
  enrollmentId: string;
  gradeKey: string;
  rules: YearRules;
  was: string;
}): Promise<void> {
  const results = await db.termResult.findMany({ where: { enrollmentId } });

  if (results.some(({ calculated, termKey }) => termKey === null && calculated !== null)) {
    return refuse("yearDecided");
  }

  const grades = [{ gradeKey: was }, { gradeKey }] as const;

  // Habits of work are on levels of their own, which may be the same where the grades' scales aren't.
  const turned = [
    ...(haveOneScale(rules, grades) ? [] : [{ NOT: HABIT_COLUMN }]),
    ...(haveOneScale(rules, grades, "habit") ? [] : [HABIT_COLUMN]),
  ];

  if (turned.length === 0) {
    return;
  }

  const inClosed = results.flatMap(({ calculated, closedAt, termKey }) =>
    closedAt && termKey ? closedTermSchema.parse(calculated).parts : [],
  );

  const open = await db.mark.count({
    where: {
      column: { OR: turned },
      columnId: { notIn: inClosed.map(({ columnId }) => columnId) },
      enrollmentId,
      isExcused: false,
    },
  });

  if (open > 0) {
    refuse("otherScale");
  }
}

/** Where next year's draft put them, when it has the grade that comes after the new one. */
async function moveDraftUp({
  db,
  gradeKey,
  personId,
  rules: { stages },
}: {
  db: SchoolsDb;
  gradeKey: string;
  personId: string;
  rules: YearRules;
}): Promise<void> {
  const next = getNextGrade({ grade: gradeKey, stages });

  if (next) {
    await db.enrollment.updateMany({
      data: { gradeKey: next },
      where: {
        kind: "main",
        personId,
        schoolClass: { gradeKeys: { has: next }, year: { state: "draft" } },
      },
    });
  }
}

/**
 * Another grade in the same class of several. It's the same place: their card, their number, their attendance
 * and the work they began go on. The term that's open and the year are judged by the new grade from now on,
 * and a term that's closed keeps its mark.
 */
export const changeStudentGrade = defineSchoolChange({
  alsoChanges: ["classes", "learning", "marks", "results"],
  area: "people",
  input: z.strictObject({
    enrollmentId: uuidSchema(),
    gradeKey: z.string(),
    /** The one on the screen, so an old page or a second undo never changes what somebody else did. */
    was: z.string(),
  }),
  name: "changeStudentGrade",
  output: z.object({}),
  run: async ({ db, now, school }, { enrollmentId, gradeKey, was }) => {
    const { personId, schoolClass } = await db.enrollment.findUniqueOrThrow({
      select: { personId: true, schoolClass: { select: { gradeKeys: true, yearId: true } } },
      where: { id: enrollmentId },
    });

    await holdPerson(db, personId);
    const states = await holdYears(db, [schoolClass.yearId]);
    const row = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    if (states.get(schoolClass.yearId) === "closed") {
      return refuse("closedYear");
    }

    if (row.endsOn && (row.endsOn < today || row.endsOn < row.startsOn)) {
      return refuse("notHere");
    }

    if (row.gradeKey !== was) {
      return refuse("changedSince");
    }

    if (!schoolClass.gradeKeys.includes(gradeKey)) {
      return refuse("notFound");
    }

    const { rules, state } = await readYear(db, schoolClass.yearId);
    await refuseWhatWouldTurn({ db, enrollmentId, gradeKey, rules, was });
    await db.enrollment.update({ data: { gradeKey }, where: { id: enrollmentId } });

    if (state === "open" && row.kind === "main") {
      await moveDraftUp({ db, gradeKey, personId, rules });
    }

    return { after: { gradeKey }, before: { gradeKey: was }, output: {} };
  },
  target: ({ enrollmentId }) => ({ enrollment: enrollmentId }),
});
