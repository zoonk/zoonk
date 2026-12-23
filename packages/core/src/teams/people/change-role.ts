import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { lockCompany } from "./_utils/lock-company";

const roleSchema = z.enum(["learns", "writes", "runs", "owns"]);

/** Whoever runs it gives every role but the owner's, which only an owner gives and takes. One always stays. */
export const changeRole = defineTeamsChange({
  input: z.strictObject({ personId: uuidSchema(), role: roleSchema }),
  name: "changeRole",
  needs: "runs",
  output: z.object({ id: uuidSchema(), role: roleSchema }),
  reach: "people",
  run: async ({ actor, db, tx }, { personId, role }) => {
    await lockCompany(tx, actor.organizationId);
    const person = await db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } });

    if (!person) {
      return notThere();
    }

    if (actor.role !== "owns" && (role === "owns" || person.role === "owns")) {
      return refuse("ownersOnly");
    }

    if (person.role === "owns" && role !== "owns") {
      const others = await db.teamsPerson.count({
        where: {
          id: { not: personId },
          leftOn: null,
          role: "owns",
          stays: { some: { toDay: null } },
        },
      });

      if (others === 0) {
        return refuse("lastOwner");
      }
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
