import { desc, eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { refuse } from "../access/teams-answer";
import { findClocked, findLeavesAt, toWallClock } from "../messages/who-hears";
import { findStillHere, findToChange } from "../people/_utils/find-to-change";
import { hasOtherOwner } from "../people/_utils/owners";
import { readToday } from "../people/_utils/read-today";
import { hasInvitedToday } from "../people/invite-again";
import { tellOnLastDay } from "./left-message";

/**
 * They go on until then, with a page of what goes with them. The company's morning ends their stay once it
 * passes.
 */
export const changeLastDay = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ day: z.iso.date().nullable(), personId: uuidSchema() }),
  // copied-on-purpose: each says for itself who may ask, what it takes and what it answers.
  name: "changeLastDay",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { day, personId }) => {
    const person = await findToChange(db, { actor, personId });

    const { timeZone, today } = await readToday(db, now);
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

    if (leavesOn && person.userId) {
      await tellOnLastDay(tx, { leavesOn, now, personId, timeZone });
    }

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
    canInvite: z.boolean(),
    hasCome: z.boolean(),
    hasEmail: z.boolean(),
    /** Null for whoever came in, or has no invitation on its way or sent. */
    invitation: z
      .object({
        isSent: z.boolean(),
        /** Null for one that leaves right now. */
        on: z.date().nullable(),
      })
      .nullable(),
    lastDay: z.iso.date().nullable(),
    /** What they may do there. */
    role: z.enum(["leads", "learns", "writes", "runs", "owns"]),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { personId }) => {
    const [person, { timeZone }, leading, isThere, invitedToday] = await Promise.all([
      findStillHere(db, personId),
      readToday(db, now),
      db.$count(tables.teamsGroupPeople, matching.teamsGroupPeople({ leads: true, personId })),
      db.$count(tables.teamsStays, matching.teamsStays({ personId, toDay: { isNull: true } })),
      hasInvitedToday(db, { byId: actor.personId, now, personId }),
    ]);

    const invited = person.userId
      ? null
      : await db.query.teamsMessages.findFirst({
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: { kind: "invite", personId },
        });

    // Owed within the hour of coming in, so until then it's when it would leave.
    const [coming] =
      invited || person.userId || !person.email || !isThere
        ? []
        : await findClocked(db, [personId]);

    const leavesAt = coming ? findLeavesAt(coming, { kind: "invite", now }) : null;

    return {
      canInvite: person.userId === null && person.email !== null && !invitedToday,
      hasCome: person.userId !== null,
      hasEmail: person.email !== null,
      invitation: invited
        ? {
            isSent: invited.sentAt !== null,
            // Whoever never came has no clock but the company's.
            on:
              invited.sentAt || invited.notBefore > now
                ? toWallClock(invited.sentAt ?? invited.notBefore, timeZone)
                : null,
          }
        : leavesAt && { isSent: false, on: leavesAt },
      lastDay: person.leavesOn && toIsoDay(person.leavesOn),
      role: person.role === "learns" && leading > 0 ? ("leads" as const) : person.role,
    };
  },
  tool: false,
});
