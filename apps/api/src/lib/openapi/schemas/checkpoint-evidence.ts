import { WEEKLY_ACTIVITIES } from "@zoonk/core/sessions/brain-power";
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

export const checkpointPhaseSchema = z
  .object({ index: z.number().int().min(0), name: z.string() })
  .meta({ id: "CheckpointPhase" });

export const checkpointKindSchema = z
  .enum(["boss", "finalBoss", "weekly"])
  .meta({
    description:
      "`boss`: a phase's challenge, the Trickster's big fight or a language goal's phase call. `finalBoss`: the last phase's. `weekly`: any other challenge (the Trickster's short fight, a mock or a language unit's call), with `weeklyActivity` saying which; the name is kept from an older plan",
  });

export const weeklyActivitySchema = z
  .enum(WEEKLY_ACTIVITIES)
  .meta({
    description:
      "Which `weekly` challenge it is: `trickster` for the Trickster's short fight that ends every third set, `mockExam` for a mock, `conversation` for a language call an older plan scheduled. Absent on a phase's challenge, a language unit's call and older blocks",
  });
