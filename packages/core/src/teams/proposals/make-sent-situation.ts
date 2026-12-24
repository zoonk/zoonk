import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { situationSchema } from "./proposal-contract";

/** Keeps a conversation their AI wrote as a draft, which has to pass its own test before anybody gets it. */
export const makeSentSituation = defineTeamsChange({
  input: situationSchema,
  name: "makeSentSituation",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { channels, page }) => {
    const company = await db.teamsCompany.findFirst();

    const made = await db.teamsSituation.create({
      data: {
        channels,
        isOpen: false,
        language: company?.languages[0] ?? "en",
        page,
        title: page.title,
      },
    });

    return {
      aboutId: made.id,
      after: { title: page.title },
      before: null,
      output: { situationId: made.id },
    };
  },
  tool: false,
});
