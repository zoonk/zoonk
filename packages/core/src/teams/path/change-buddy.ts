import { eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";

export const changeBuddy = defineTeamsChange({
  input: z.strictObject({
    buddy: z.strictObject({ id: uuidSchema(), until: z.iso.date() }).nullable(),
    personId: uuidSchema(),
  }),
  name: "changeBuddy",
  needs: "leads",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ db, now }, { buddy, personId }) => {
    const [person, named, { today }] = await Promise.all([
      db.query.teamsPeople.findFirst({
        where: { id: personId, leftOn: { isNull: true } },
        with: { buddy: { columns: { id: true, name: true } } },
      }),
      buddy ? db.names.findFirst({ where: { id: buddy.id } }) : null,
      readToday(db, now),
    ]);

    if (!person || (buddy && !(await db.workThere([buddy.id])))) {
      return notThere();
    }

    if (buddy?.id === personId) {
      return refuse("themselves");
    }

    if (buddy && buddy.until < toIsoDay(today)) {
      return refuse("dayPassed");
    }

    await db
      .update(tables.teamsPeople)
      .set({ buddyId: buddy?.id ?? null, buddyUntil: buddy ? new Date(buddy.until) : null })
      .where(eq(tables.teamsPeople.id, personId));

    return {
      aboutId: personId,
      after: { buddy: named?.name ?? null, until: buddy?.until ?? null },
      before: { buddy: person.buddy?.name ?? null },
      output: { personId },
    };
  },
  tool: false,
});
