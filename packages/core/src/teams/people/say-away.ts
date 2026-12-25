import { eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { lockPeople } from "../work/_utils/lock-people";
import { readToday } from "./_utils/read-today";
import { comeBack, wasSaid } from "./away";

/**
 * Nothing reaches them meanwhile, and their days move by the ones they missed. Why isn't asked: it's theirs.
 */
export const sayAway = defineTeamsChange({
  input: z.strictObject({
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
    await lockPeople(tx, { organizationId, personIds: [personId] });

    const [person, { today }] = await Promise.all([
      db.query.teamsPeople.findFirst({
        with: { stays: { where: { toDay: { isNull: true } } } },
        where: { id: personId, leftOn: { isNull: true } },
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
    const isOver = away !== null && away.until !== null && away.until <= toIsoDay(today);

    if (isOver && (await wasSaid(tx, { away, organizationId, person }))) {
      return { aboutId: personId, after: null, before: null, isRepeat: true, output: { personId } };
    }

    if (away) {
      await db
        .update(tables.teamsPeople)
        .set({ awayFrom: new Date(away.from), awayUntil: away.until ? new Date(away.until) : null })
        .where(eq(tables.teamsPeople.id, personId));
    } else if (isAhead) {
      await db
        .update(tables.teamsPeople)
        .set({ awayFrom: null, awayUntil: null })
        .where(eq(tables.teamsPeople.id, personId));
    }

    if (away ? isOver : !isAhead) {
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
