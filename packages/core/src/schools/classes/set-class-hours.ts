import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { classMeetsSchema } from "../day/class-meets";
import { readYear } from "../years/saved-year";

/** More than any class has. */
const MOST_SUBJECTS = 60;

/** When a class has each of these subjects, by the day of the school's cycle. The ones left out stay as they are. */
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
  run: async ({ db }, { classId, hours }) => {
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

    // A subject of another class isn't this one's to change.
    if (before.length !== new Set(hours.map(({ classSubjectId }) => classSubjectId)).size) {
      return refuse("notInClass");
    }

    for (const { classSubjectId, meets } of hours) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.classSubjects)
        .set({ meets })
        .where(eq(tables.classSubjects.id, classSubjectId));
    }

    return { after: { hours }, before: { hours: before }, output: {} };
  },
  target: ({ classId }) => ({ class: classId }),
});
