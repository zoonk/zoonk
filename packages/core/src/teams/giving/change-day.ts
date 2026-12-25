import { eq, tables } from "@zoonk/db";
import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { givenBySchema } from "./_utils/give-contract";
import { nameSome, readGiving, readTheirs } from "./_utils/read-giving";
import { giveOut } from "./give-out";

export async function checkDay(
  db: CompanyDb,
  { day, now }: { day: string | null; now: Date },
): Promise<Date | null> {
  if (day === null) {
    return null;
  }

  const { today } = await readToday(db, now);
  const dueOn = new Date(day);
  return dueOn < today ? refuse("dayPassed") : dueOn;
}

export const changeDay = defineTeamsChange({
  input: z.strictObject({ assignmentId: uuidSchema(), by: givenBySchema }),
  name: "changeDay",
  needs: "leads",
  output: z.object({ assignmentId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { assignmentId, by }) => {
    const { organizationId, userId } = actor;
    const giving = await readGiving({ actor, db, tx }, assignmentId);

    if (giving.stoppedAt) {
      return refuse("stopped");
    }

    const dueOn = await checkDay(db, { day: by?.kind === "day" ? by.day : null, now });
    const dueInDays = by?.kind === "daysIn" ? by.days : null;
    const { today: datedOn } = await readToday(db, now);

    await db
      .update(tables.teamsAssignments)
      .set({ datedOn, dueInDays, dueOn })
      .where(eq(tables.teamsAssignments.id, assignmentId));

    await giveOut(tx, { assignmentId, isRedated: true, now, organizationId, userId });

    return {
      aboutId: assignmentId,
      after: {
        by: by?.kind === "day" ? by.day : dueInDays,
        title: giving.title,
        to: nameSome(giving.to),
      },
      before: { by: giving.dueOn ? toIsoDay(giving.dueOn) : giving.dueInDays },
      output: { assignmentId },
    };
  },
  tool: false,
});

export const changeTheirDay = defineTeamsChange({
  input: z.strictObject({ day: z.iso.date().nullable(), workId: uuidSchema() }),
  name: "changeTheirDay",
  needs: "leads",
  output: z.object({ workId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now }, { day, workId }) => {
    const { dueOn: before, personId, title } = await readTheirs({ actor, db }, workId);
    const dueOn = await checkDay(db, { day, now });

    await db
      .update(tables.teamsWorks)
      .set({ dueOn })
      .where(matching.teamsWorks({ doneOn: { isNull: true }, id: workId }));

    return {
      aboutId: personId,
      after: { by: day, title },
      before: { by: before && toIsoDay(before) },
      output: { workId },
    };
  },
  tool: false,
});
