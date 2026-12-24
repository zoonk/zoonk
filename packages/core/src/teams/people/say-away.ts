import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { toIsoDay } from "../required/_utils/today";
import { readToday } from "./_utils/read-today";
import { comeBack } from "./away";

/**
 * Somebody is out, from one day until the one they're back, or until somebody says so. Nothing reaches them
 * meanwhile, and their days move by the ones they missed. Why isn't asked: it's theirs.
 */
export const sayAway = defineTeamsChange({
  input: z.strictObject({
    /** Null when they're back. */
    away: z
      .strictObject({ from: z.iso.date(), until: z.iso.date().nullable() })
      .refine(({ from, until }) => until === null || from < until, { path: ["until"] })
      .nullable(),
    personId: uuidSchema(),
  }),
  name: "sayAway",
  needs: "leads",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor: { organizationId }, db, now, tx }, { away, personId }) => {
    const [person, { today }] = await Promise.all([
      db.teamsPerson.findFirst({
        include: { stays: { where: { toDay: null } } },
        where: { id: personId, leftOn: null },
      }),
      readToday(db, now),
    ]);

    if (!person) {
      return notThere();
    }

    const [stay] = person.stays;

    if (away && stay && new Date(away.from) < stay.fromDay) {
      return refuse("beforeTheyCame");
    }

    const isAhead = person.awayFrom !== null && person.awayFrom > today;

    if (away) {
      await db.teamsPerson.updateMany({
        data: {
          awayFrom: new Date(away.from),
          awayUntil: away.until ? new Date(away.until) : null,
        },
        where: { id: personId },
      });
    } else if (isAhead) {
      await db.teamsPerson.updateMany({
        data: { awayFrom: null, awayUntil: null },
        where: { id: personId },
      });
    }

    // Said after the fact, or back today: their days move now.
    if (away ? away.until !== null && away.until <= toIsoDay(today) : !isAhead) {
      await comeBack(tx, { now, organizationId, personId });
    }

    return {
      aboutId: personId,
      after: { from: away?.from ?? null, until: away?.until ?? null },
      before: { from: person.awayFrom && toIsoDay(person.awayFrom) },
      output: { personId },
    };
  },
  tool: false,
});
