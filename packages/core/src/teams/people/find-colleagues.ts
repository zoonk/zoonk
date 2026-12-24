import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findPresentNames } from "./_utils/present-names";

const MAX_SEARCH = 80;

/** Colleagues by name and nothing else, for whoever writes a course to ask one or name who keeps it. */
export const findColleagues = defineTeamsRead({
  input: z.strictObject({ search: z.string().trim().max(MAX_SEARCH) }),
  name: "findColleagues",
  needs: "writes",
  output: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  reach: "company",
  run: ({ actor: { organizationId } }, { search }) =>
    findPresentNames(prisma, { organizationId, search }),
  tool: false,
});
