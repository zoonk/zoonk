import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const challengeStartResponseSchema = z
  .object({
    blockId: uuidSchema().meta({ description: "The checkpoint it's played in (see /checkpoints)" }),
    sessionId: uuidSchema(),
  })
  .meta({ id: "ChallengeStart" });

export const challengeGenerationSchema = z
  .object({
    generationId: z
      .string()
      .nullable()
      .meta({
        description: "The run writing the questions: stream GET /generations/{generationId}/events",
      }),
    status: z
      .enum(["ready", "generating"])
      .meta({
        description:
          "`ready`: start the challenge now. `generating`: follow the run's stream until `challengeQuestionsReady`, then start it",
      }),
  })
  .meta({ id: "ChallengeGeneration" });
