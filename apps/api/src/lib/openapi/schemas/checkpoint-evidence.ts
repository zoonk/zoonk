import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const checkpointAnsweredQuestionsSchema = z
  .array(z.object({ isCorrect: z.boolean(), itemId: uuidSchema() }))
  .optional()
  .meta({
    description: "Saved checkpoint verdicts, including questions whose content was removed",
  });

export const checkpointEndedWithoutQuestionsSchema = z
  .boolean()
  .optional()
  .meta({ description: "Ended without a verdict because no remaining question could be asked" });

export const checkpointKindSchema = z
  .enum(["boss", "finalBoss", "weekly"])
  .meta({
    description:
      "`boss`: the Trickster's fight that ends a stage. `finalBoss`: the last stage's. `weekly`: any other challenge (a mock or a language unit's call); the name is kept from an older plan",
  });
