import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { findToChange } from "./_utils/find-to-change";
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
    const person = await findToChange(db, { actor, personId });

    if (role === "owns" && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    if (person.role === "owns" && role !== "owns" && (await isLastOwner(db, personId))) {
      return refuse("lastOwner");
    }

    await db.update(tables.teamsPeople).set({ role }).where(eq(tables.teamsPeople.id, personId));

    return {
      aboutId: personId,
      after: { role },
      before: { role: person.role },
      output: { id: personId, role },
    };
  },
  tool: false,
});
