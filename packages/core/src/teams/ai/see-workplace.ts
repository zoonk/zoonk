import { db, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { hasLivePlan } from "../has-live-plan";
import { countTeams } from "./count-teams";

export const seeWorkplace = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeWorkplace",
  needs: "writes",
  output: z.object({
    aiProposes: z.boolean(),
    country: z.string(),
    hasPlan: z.boolean(),
    languages: z.array(z.string()),
    name: z.string(),
    people: z.int(),
    seesNames: z.boolean(),
    teams: z.array(z.object({ id: uuidSchema(), name: z.string(), people: z.int() })),
    waiting: z.int(),
    wordsItAvoids: z.array(z.string()),
    wordsItUses: z.array(z.string()),
    work: z.array(z.string()),
  }),
  reach: "company",
  run: async ({ actor: { organizationId, seesNames }, db: client }) => {
    const [company, look, counted, hasPlan, waiting] = await Promise.all([
      client.query.teamsCompanies.findFirst().then(foundRow),
      client.organization.read(),
      countTeams(db, organizationId),
      hasLivePlan(organizationId),
      client.$count(tables.teamsProposals, eq(tables.teamsProposals.state, "waiting")),
    ]);

    return { ...company, ...counted, hasPlan, name: look.name, seesNames, waiting };
  },
  tool: true,
});
