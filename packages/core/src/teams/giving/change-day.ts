import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { toIsoDay } from "../required/_utils/today";
import { givenBySchema } from "./_utils/give-contract";
import { nameSome, readGiving } from "./_utils/read-giving";
import { giveOut } from "./give-out";

/** A day somebody can still do something by, where the company is. */
export async function checkDay(
  db: CompanyDb,
  { day, now }: { day: string | null; now: Date },
): Promise<Date | null> {
  if (day === null) {
    return null;
  }

  const { timeZone } = await db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } });
  const dueOn = new Date(day);
  return dueOn < getDateInTimeZone({ date: now, timeZone }) ? refuse("dayPassed") : dueOn;
}

/** By when something given is, for everybody who still has it open and whoever gets it later. */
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

    await db.teamsAssignment.updateMany({
      data: { dueInDays, dueOn },
      where: { id: assignmentId },
    });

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

/** By when one person does it. Whoever else has the same keeps their day. */
export const changeTheirDay = defineTeamsChange({
  input: z.strictObject({ day: z.iso.date().nullable(), workId: uuidSchema() }),
  name: "changeTheirDay",
  needs: "leads",
  output: z.object({ workId: uuidSchema() }),
  reach: "people",
  run: async ({ db, now }, { day, workId }) => {
    const work = await db.teamsWork.findFirst({
      include: {
        assignment: { select: { words: true } },
        situation: { select: { title: true } },
        training: { select: { title: true } },
      },
      where: { doneOn: null, id: workId },
    });

    if (!work) {
      return notThere();
    }

    const dueOn = await checkDay(db, { day, now });
    await db.teamsWork.updateMany({ data: { dueOn }, where: { doneOn: null, id: workId } });

    return {
      aboutId: work.personId,
      after: {
        by: day,
        title: work.training?.title ?? work.situation?.title ?? work.assignment.words,
      },
      before: { by: work.dueOn && toIsoDay(work.dueOn) },
      output: { workId },
    };
  },
  tool: false,
});
