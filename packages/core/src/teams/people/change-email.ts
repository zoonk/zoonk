import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { refuse } from "../access/teams-answer";
import { inviteNewEmails } from "../joining/_utils/invite-new-email";
import { isEmail } from "../joining/list/match-columns";
import { NO_INVITATION } from "../joining/tokens";
import { sendSoon } from "../messages/owe-message";
import { findToChange } from "./_utils/find-to-change";

const MAX_EMAIL = 254;

/** Until they log in. From then on it's the account they come in with, and somebody with another is another person. */
export const changeEmail = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    email: z.string().trim().toLowerCase().max(MAX_EMAIL),
    personId: uuidSchema(),
  }),
  name: "changeEmail",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, tx }, { email, personId }) => {
    const person = await findToChange(db, { actor, personId });

    if (person.userId) {
      return refuse("alreadyIn");
    }

    if (!isEmail(email)) {
      return refuse("notEmail");
    }

    const isTaken = await db.$count(
      tables.teamsPeople,
      matching.teamsPeople({ email, id: { ne: personId }, leftOn: { isNull: true } }),
    );

    if (isTaken > 0) {
      return refuse("taken");
    }

    const isRepeat = person.email === email;

    if (!isRepeat) {
      await db
        .update(tables.teamsPeople)
        .set({ ...NO_INVITATION, email })
        .where(eq(tables.teamsPeople.id, personId));

      await inviteNewEmails(tx, {
        about: `email:${email}`,
        organizationId: actor.organizationId,
        personIds: [personId],
      });

      await sendSoon(tx, actor);
    }

    return {
      aboutId: personId,
      after: { email },
      before: { email: person.email },
      isRepeat,
      output: { personId },
    };
  },
  tool: false,
});
