import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { isLastOwner } from "./_utils/is-last-owner";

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
  run: async ({ actor, db }, { personId, role }) => {
    const person = await db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } });

    if (!person) {
      return notThere();
    }

    if (actor.role !== "owns" && (role === "owns" || person.role === "owns")) {
      return refuse("ownersOnly");
    }

    if (person.role === "owns" && role !== "owns" && (await isLastOwner(db, personId))) {
      return refuse("lastOwner");
    }

    await db.teamsPerson.updateMany({ data: { role }, where: { id: personId } });

    return {
      aboutId: personId,
      after: { role },
      before: { role: person.role },
      output: { id: personId, role },
    };
  },
  tool: false,
});
