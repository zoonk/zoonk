import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_TYPED_ANSWER_LENGTH } from "./contract";

export const answerExplanationInputSchema = z
  .object({
    answer: z
      .string()
      .trim()
      .min(1)
      .max(MAX_TYPED_ANSWER_LENGTH)
      .meta({ description: "The learner's wrong typed answer" }),
  })
  .strict()
  .meta({ id: "AnswerExplanationRequest" });

export const answerExplanationSchema = z
  .object({
    explanation: z.string(),
    explanationId: uuidSchema().meta({
      description: "The answer explanation this feedback is about",
    }),
    reused: z
      .boolean()
      .meta({ description: "Another learner gave the same answer before, so no model ran" }),
  })
  .meta({ id: "AnswerExplanation" });
