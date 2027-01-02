import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findPresentNames } from "./_utils/present-names";
import { personLookSchema } from "./person-look-contract";

const MAX_SEARCH = 80;

export const findColleagues = defineTeamsRead({
  input: z.strictObject({ search: z.string().trim().max(MAX_SEARCH) }),
  name: "findColleagues",
  needs: "writes",
  output: z.array(z.object({ id: uuidSchema(), look: personLookSchema, name: z.string() })),
  reach: "company",
  run: async ({ actor: { organizationId }, db: company }, { search }) => {
    const found = await findPresentNames(db, { organizationId, search });
    const lookOf = await company.findLooks(found.map(({ id }) => id));
    return found.map((person) => ({ ...person, look: lookOf(person.id) }));
  },
  tool: false,
});
