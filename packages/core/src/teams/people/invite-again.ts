import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";

/** Another invitation for somebody whose first one ended or got lost. The new one ends the one before. */
export const inviteAgain = defineTeamsChange({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "inviteAgain",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, tx }, { personId }) => {
    const person = await db.teamsPerson.findFirst({
      where: { approvedAt: { not: null }, id: personId, leftOn: null },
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
    return { aboutId: personId, after: null, before: null, output: { personId } };
  },
  tool: false,
});
