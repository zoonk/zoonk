import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { classMeetsSchema } from "../day/class-meets";
import { readTheirSubjects } from "../day/their-subjects";
import { followTimetable } from "../teaching/follow-timetable";
import { readYear } from "../years/saved-year";

/** More than any class has. */
const MOST_SUBJECTS = 60;

/**
 * When a class has each of these subjects, by the day of the school's cycle. The ones left out stay as they are, and
 * what was planned goes to the new hours.
 */
export const setClassHours = defineSchoolChange({
  alsoChanges: ["attendance", "teaching"],
  area: "classes",
  input: z.strictObject({
    classId: uuidSchema(),
    hours: z
      .array(z.strictObject({ classSubjectId: uuidSchema(), meets: classMeetsSchema }))
      .min(1)
      .max(MOST_SUBJECTS),
  }),
  name: "setClassHours",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { classId, hours }) => {
    const { subjects, yearId } = foundRow(
      await db.query.schoolClasses.findFirst({
        columns: { yearId: true },
        where: { id: classId },
        with: { subjects: { columns: { id: true, meets: true } } },
      }),
    );

    const {
      rules: { cycle },
    } = await readYear(db, yearId);

    const lastDay = cycle.by === "classDay" ? cycle.days : cycle.weeks * DAYS_PER_WEEK;

    if (hours.some(({ meets }) => meets.some(({ day }) => day > lastDay))) {
      return refuse("notInCycle");
    }

    const before = subjects.flatMap(({ id, meets }) =>
      hours.some(({ classSubjectId }) => classSubjectId === id)
        ? [{ classSubjectId: id, meets: classMeetsSchema.parse(meets) }]
        : [],
    );

    const isTheirs = await readTheirSubjects({
      action: "change",
      area: "classes",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    // A school may let its teachers change their classes, and each one's subjects stay their own.
    if (
      before.length !== new Set(hours.map(({ classSubjectId }) => classSubjectId)).size ||
      !hours.every(({ classSubjectId }) => isTheirs(classSubjectId))
    ) {
      return refuse("notTheirs");
    }

    const today = getSchoolDay({ now, timeZone: school.timeZone });

    // One transaction has one connection.
    for (const { classSubjectId, meets } of hours) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await db
        .update(tables.classSubjects)
        .set({ meets })
        .where(eq(tables.classSubjects.id, classSubjectId));

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await followTimetable({ classSubjectId, db, today });
    }

    return { after: { hours }, before: { hours: before }, output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
