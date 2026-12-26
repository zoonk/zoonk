import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { findToChange } from "./_utils/find-to-change";
import { giveRole } from "./_utils/give-role";
import { hasOtherOwner } from "./_utils/owners";

const roleSchema = z.enum(["learns", "writes", "runs", "owns"]);

/**
 * Whoever runs it gives every role but the owner's, which only an owner gives and takes. One owner always
 * stays.
 */
export const changeRole = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personId: uuidSchema(), role: roleSchema }),
  name: "changeRole",
  needs: "runs",
  output: z.object({ id: uuidSchema(), role: roleSchema }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { personId, role }) => {
    const person = await findToChange(db, { actor, personId });

    if (role === "owns" && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    if (
      person.role === "owns" &&
      role !== "owns" &&
      !(await hasOtherOwner(tx, { organizationId: actor.organizationId, personIds: [personId] }))
    ) {
      return refuse("lastOwner");
    }

    if (person.role !== role) {
      await giveRole(db, { now, personId, role });
    }

    return {
      aboutId: personId,
      after: { role },
      before: { role: person.role },
      output: { id: personId, role },
    };
  },
  tool: false,
});
