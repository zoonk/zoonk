import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { addSituation } from "./add-situation";
import { situationSchema } from "./proposal-contract";

export const makeSentSituation = defineTeamsChange({
  input: situationSchema,
  name: "makeSentSituation",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { channels, page }) => {
    const company = await db.query.teamsCompanies.findFirst();

    return addSituation(db, { channels, language: company?.languages[0] ?? "en", page });
  },
  tool: false,
});
