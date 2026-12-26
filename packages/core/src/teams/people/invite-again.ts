import { desc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { oweMessage, sendSoon } from "../messages/owe-message";
import { readToday } from "./_utils/read-today";

/** Each of whoever runs people invites somebody once a day, so nobody's mailbox fills. */
export async function hasInvitedToday(
  db: PeopleDb,
  { byId, now, personId }: { byId: string; now: Date; personId: string },
): Promise<boolean> {
  const [last, { today }] = await Promise.all([
    db.query.teamsMessages.findFirst({
      columns: { day: true },
      orderBy: (row) => [desc(row.day)],
      where: { about: byId, kind: "invite", personId },
    }),
    readToday(db, now),
  ]);

  return last !== undefined && last.day >= today;
}

/** It leaves now, since somebody pressed for it, and takes the place of one that waits. It ends the one before. */
export const inviteAgain = defineTeamsChange({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "inviteAgain",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { personId }) => {
    const person = await db.query.teamsPeople.findFirst({
      where: { approvedAt: { isNotNull: true }, id: personId, leftOn: { isNull: true } },
    });

    if (!person) {
      return notThere();
    }

    if (person.userId) {
      return refuse("alreadyIn");
    }

    if (!person.email) {
      return refuse("noEmail");
    }

    if (await hasInvitedToday(db, { byId: actor.personId, now, personId })) {
      return refuse("invitedToday");
    }

    await oweMessage(tx, {
      about: actor.personId,
      atAnyHour: true,
      kind: "invite",
      notBefore: now,
      personId,
    });

    await sendSoon(tx, actor);
    return { aboutId: personId, after: null, before: null, output: { personId } };
  },
  tool: false,
});
