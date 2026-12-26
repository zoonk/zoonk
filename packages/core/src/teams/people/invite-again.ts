import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";
import { findWhoHears, leavesAtSchema } from "../messages/who-hears";

/** The new one ends the one before. */
export const inviteAgain = defineTeamsChange({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "inviteAgain",
  needs: "runs",
  output: z.object({ leavesAt: leavesAtSchema, personId: uuidSchema() }),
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

    await oweMessage(tx, { about: actor.personId, kind: "invite", personId });
    const { leavesAt } = await findWhoHears(db, { kind: "invite", now, personIds: [personId] });
    return { aboutId: personId, after: null, before: null, output: { leavesAt, personId } };
  },
  tool: false,
});
