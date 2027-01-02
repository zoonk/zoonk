import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { findToChange } from "./_utils/find-to-change";

const MAX_NAME = 80;
const nameSchema = z.string().trim().min(1).max(MAX_NAME);

/** How the company calls them from now on. A record made before goes on with the name it has. */
export const renamePerson = defineTeamsChange({
  input: z.strictObject({ name: nameSchema, personId: uuidSchema() }),
  name: "renamePerson",
  needs: "runs",
  output: z.object({ id: uuidSchema(), name: z.string() }),
  reach: "people",
  run: async ({ actor, db }, { name, personId }) => {
    const person = await findToChange(db, { actor, personId });
    await db.update(tables.teamsPeople).set({ name }).where(eq(tables.teamsPeople.id, personId));

    return {
      aboutId: personId,
      after: { name },
      before: { name: person.name },
      isRepeat: person.name === name,
      output: { id: personId, name },
    };
  },
  tool: false,
});
