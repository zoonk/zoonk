import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { toSchoolDay } from "../work/given-rows";
import { isRoundOver } from "./give-round";

const roundsSchema = z.object({
  /** Given and not over yet, the soonest to end first. */
  running: z.array(
    z.object({ firstDay: z.iso.date(), id: z.string(), lastDay: z.iso.date(), title: z.string() }),
  ),
  today: z.iso.date(),
});

export type RunningRounds = z.output<typeof roundsSchema>;

/** The tests for many classes an office gave whose last day is still to come. */
export const seeRounds = defineSchoolRead({
  area: "rounds",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeRounds",
  output: roundsSchema,
  run: async ({ db, now, school: { timeZone } }) => {
    const rounds = await db.query.testRounds.findMany({
      orderBy: { lastDay: "asc" },
      where: { givenAt: { isNotNull: true } },
    });

    return {
      running: rounds.flatMap(({ firstDay, id, lastDay, title }) =>
        firstDay && lastDay && !isRoundOver({ lastDay, now, timeZone })
          ? [{ firstDay: toIsoDay(firstDay), id, lastDay: toIsoDay(lastDay), title }]
          : [],
      ),
      today: toSchoolDay(now, timeZone),
    };
  },
  target: ({ schoolId }) => ({ officeOf: schoolId }),
});
