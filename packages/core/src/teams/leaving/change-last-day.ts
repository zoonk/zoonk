import { eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findToChange } from "../people/_utils/find-to-change";
import { hasOtherOwner } from "../people/_utils/owners";
import { readToday } from "../people/_utils/read-today";

/**
 * They go on until then, with a page of what goes with them. The company's morning ends their stay once it
 * passes.
 */
export const changeLastDay = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ day: z.iso.date().nullable(), personId: uuidSchema() }),
  name: "changeLastDay",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { day, personId }) => {
    const person = await findToChange(db, { actor, personId });

    const { today } = await readToday(db, now);
    const leavesOn = day ? new Date(day) : null;

    if (leavesOn && leavesOn < today) {
      return refuse("passed");
    }

    if (
      leavesOn &&
      person.role === "owns" &&
      !(await hasOtherOwner(tx, { organizationId: actor.organizationId, personIds: [personId] }))
    ) {
      return refuse("lastOwner");
    }

    await db
      .update(tables.teamsPeople)
      .set({ leavesOn })
      .where(eq(tables.teamsPeople.id, personId));

    return {
      aboutId: personId,
      after: { day },
      before: { day: person.leavesOn && toIsoDay(person.leavesOn) },
      output: { personId },
    };
  },
  tool: false,
});

export const seePlace = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seePlace",
  needs: "runs",
  output: z.object({
    hasCome: z.boolean(),
    hasEmail: z.boolean(),
    lastDay: z.iso.date().nullable(),
  }),
  reach: "people",
  run: async ({ db }, { personId }) => {
    const person = await db.query.teamsPeople.findFirst({
      where: { id: personId, leftOn: { isNull: true } },
    });

    return person
      ? {
          hasCome: person.userId !== null,
          hasEmail: person.email !== null,
          lastDay: person.leavesOn && toIsoDay(person.leavesOn),
        }
      : notThere();
  },
  tool: false,
});
