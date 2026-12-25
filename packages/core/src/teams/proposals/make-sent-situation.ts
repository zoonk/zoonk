import { foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { situationSchema } from "./proposal-contract";

export const makeSentSituation = defineTeamsChange({
  input: situationSchema,
  name: "makeSentSituation",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { channels, page }) => {
    const company = await db.query.teamsCompanies.findFirst();

    const made = foundRow(
      await db
        .insert(tables.teamsSituations)
        .values({
          channels,
          isOpen: false,
          language: company?.languages[0] ?? "en",
          page,
          title: page.title,
        })
        .returning(),
    );

    return {
      aboutId: made.id,
      after: { title: page.title },
      before: null,
      output: { situationId: made.id },
    };
  },
  tool: false,
});
