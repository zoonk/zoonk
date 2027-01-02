import { eq, foundRow, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { oweNextUnit } from "../content/owe-content";
import { findPinnedPlan } from "../teaching/pin-plan";

const MAX_WORDS = 1000;
const MOST_IN_A_DAY = 20;

/** Writes one class in the diary: that it was taught, or that it wasn't, and what the next one should know. */
export const sayHowItWent = defineSchoolChange({
  alsoChanges: ["learning"],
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
  isOnPhone: true,
  name: "sayHowItWent",
  output: z.object({ id: z.string() }),
  run: async ({ db, now, school }, { classSubjectId, day, isFinished, note, slot, state }) => {
    const date = parseIsoDay(day);

    if (date > getSchoolDay({ now, timeZone: school.timeZone })) {
      return refuse("notYet");
    }

    const { rowCount } = await db
      .insert(tables.classSessions)
      .values({ classSubjectId, day: date, gradeKey: null, slot })
      .onConflictDoNothing();

    const { id, ...session } = foundRow(
      await db.query.classSessions.findFirst({
        where: { classSubjectId, day: { eq: date }, gradeKey: { isNull: true }, slot },
      }),
    );

    foundRow(
      await db
        .update(tables.classSessions)
        .set({ note: note || null, state })
        .where(eq(tables.classSessions.id, id))
        .returning({ id: tables.classSessions.id }),
    );

    // What was planned becomes what the diary says was taught, for each grade of the class.
    const planned = await db.query.classSessions.findMany({
      where: { classSubjectId, day: { eq: date }, itemIds: { ne: [] }, slot },
    });

    for (const one of planned) {
      const taughtItemIds = state === "taught" && isFinished ? one.itemIds : [];
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const planId = state === "taught" ? await findPinnedPlan({ db, session: one }) : one.planId;

      const seenPlanId = one.seenPlanId ?? planId;

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await db
        .update(tables.classSessions)
        .set({ planId, seenPlanId, state, taughtItemIds })
        .where(eq(tables.classSessions.id, one.id))
        .returning({ id: tables.classSessions.id })
        .then(foundRow);
    }

    await oweNextUnit(db, { classSubjectId, now });

    return {
      after: { note, state },
      before: rowCount === 1 ? null : { note: session.note, state: session.state },
      output: { id },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
