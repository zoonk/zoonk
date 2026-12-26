import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { byName } from "./_utils/by-name";
import { findOwners } from "./_utils/owners";

/** By name, for anybody who works there: whom to ask about what only an owner sees. */
export const listOwners = defineTeamsRead({
  input: z.strictObject({}),
  name: "listOwners",
  needs: "works",
  output: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  reach: "company",
  run: async ({ actor: { organizationId } }) => {
    const owners = await findOwners(db, [organizationId]);
    return owners.toSorted(byName).map(({ id, name }) => ({ id, name }));
  },
  tool: false,
});
