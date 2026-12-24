import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { oweNextUnit } from "../content/owe-content";
import { toDate } from "./day-date";

const MAX_WORDS = 1000;
const MOST_IN_A_DAY = 20;

/** Writes one class in the diary: that it was taught, or that it wasn't, and what the next one should know. */
export const sayHowItWent = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    day: z.iso.date(),
    /** False when there's more of it to teach, so it comes again. */
    isFinished: z.boolean().default(true),
    note: z.string().trim().max(MAX_WORDS),
    /** Which of its classes of the day, from 1. */
    slot: z.int().min(1).max(MOST_IN_A_DAY),
    state: z.enum(["skipped", "taught"]),
  }),
  name: "sayHowItWent",
  output: z.object({ id: z.string() }),
  run: async ({ db, now, school }, { classSubjectId, day, isFinished, note, slot, state }) => {
    const date = toDate(day);

    if (date > getSchoolDay({ now, timeZone: school.timeZone })) {
      return refuse("notYet");
    }

    const place = { classSubjectId, day: date, gradeKey: null, slot };
    const { count } = await db.classSession.createMany({ data: place, skipDuplicates: true });
    const { id, ...session } = await db.classSession.findFirstOrThrow({ where: place });
    await db.classSession.update({ data: { note: note || null, state }, where: { id } });

    // What was planned becomes what the diary says was taught, for each grade of the class.
    const planned = await db.classSession.findMany({
      select: { id: true, itemIds: true },
      where: { classSubjectId, day: date, itemIds: { isEmpty: false }, slot },
    });

    for (const { id: plannedId, itemIds } of planned) {
      const taughtItemIds = state === "taught" && isFinished ? itemIds : [];
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.classSession.update({ data: { state, taughtItemIds }, where: { id: plannedId } });
    }

    await oweNextUnit(db, { classSubjectId, now });

    return {
      after: { note, state },
      before: count === 1 ? null : { note: session.note, state: session.state },
      output: { id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
