import "server-only";
import { tables } from "@zoonk/db";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { oweMessages, sendSoon } from "../messages/owe-message";
import { FIRST_INVITATION } from "../messages/way-in";
import { findClocked, findLeavesAt, leavesAtSchema, toWallClock } from "../messages/who-hears";
import { readToday } from "./_utils/read-today";

/** Whoever may come in already, and whose first invitation still waits for hours somebody works. */
async function findHeld(db: PeopleDb, now: Date) {
  const people = await db.query.teamsPeople.findMany({
    columns: { id: true },
    where: {
      NOT: { messages: { kind: "invite", sentAt: { isNotNull: true } } },
      approvedAt: { isNotNull: true },
      email: { isNotNull: true },
      leftOn: { isNull: true },
      stays: { toDay: { isNull: true } },
      userId: { isNull: true },
    },
  });

  const personIds = people.map(({ id }) => id);

  const [clocked, owed, { timeZone }] = await Promise.all([
    findClocked(db, personIds),
    db.query.teamsMessages.findMany({
      columns: { id: true, notBefore: true, personId: true },
      where: { kind: "invite", personId: { in: personIds }, sentAt: { isNull: true } },
    }),
    readToday(db, now),
  ]);

  const byPerson = new Map(owed.map((message) => [message.personId, message]));

  return clocked.flatMap((person) => {
    const message = byPerson.get(person.id);

    // Owed within minutes of coming in, so until then it's when it would leave.
    const leavesAt = message
      ? message.notBefore > now && toWallClock(message.notBefore, timeZone)
      : findLeavesAt(person, { kind: "invite", now });

    return leavesAt ? [{ leavesAt, messageId: message?.id, personId: person.id }] : [];
  });
}

export const seeHeldInvitations = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeHeldInvitations",
  needs: "runs",
  output: z.object({
    count: z.int().nonnegative(),
    /** By when everybody has it. */
    leavesAt: leavesAtSchema,
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const held = await findHeld(db, now);

    return {
      count: held.length,
      leavesAt:
        held.map(({ leavesAt }) => leavesAt).toSorted((a, b) => Number(b) - Number(a))[0] ?? null,
    };
  },
  tool: false,
});

/** Whoever starts later keeps the day before their first one. */
export const sendInvitations = defineTeamsChange({
  input: z.strictObject({}),
  name: "sendInvitations",
  needs: "runs",
  output: z.object({ count: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }) => {
    const held = await findHeld(db, now);

    await db
      .update(tables.teamsMessages)
      .set({ atAnyHour: true, notBefore: now })
      .where(
        matching.teamsMessages({
          id: { in: held.flatMap(({ messageId }) => messageId ?? []) },
          sentAt: { isNull: true },
        }),
      );

    await oweMessages(tx, {
      about: FIRST_INVITATION,
      atAnyHour: true,
      kind: "invite",
      notBefore: now,
      personIds: held.flatMap(({ messageId, personId }) => (messageId ? [] : [personId])),
    });

    await sendSoon(tx, actor);

    return {
      aboutId: null,
      after: { count: held.length },
      before: null,
      isRepeat: held.length === 0,
      output: { count: held.length },
    };
  },
  tool: false,
});
