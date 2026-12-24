import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { toDate } from "./day-date";

const MAX_WORDS = 1000;
const MOST_IN_A_DAY = 20;

/** Writes one class in the diary: that it was taught, or that it wasn't, and what the next one should know. */
export const sayHowItWent = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    day: z.iso.date(),
    note: z.string().trim().max(MAX_WORDS),
    /** Which of its classes of the day, from 1. */
    slot: z.int().min(1).max(MOST_IN_A_DAY),
    state: z.enum(["skipped", "taught"]),
  }),
  name: "sayHowItWent",
  output: z.object({ id: z.string() }),
  run: async ({ db, now, school }, { classSubjectId, day, note, slot, state }) => {
    const date = toDate(day);

    if (date > getSchoolDay({ now, timeZone: school.timeZone })) {
      return refuse("notYet");
    }

    const place = { classSubjectId, day: date, gradeKey: null, slot };
    const { count } = await db.classSession.createMany({ data: place, skipDuplicates: true });
    const { id, ...session } = await db.classSession.findFirstOrThrow({ where: place });
    await db.classSession.update({ data: { note: note || null, state }, where: { id } });

    return {
      after: { note, state },
      before: count === 1 ? null : { note: session.note, state: session.state },
      output: { id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
