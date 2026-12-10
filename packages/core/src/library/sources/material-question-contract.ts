import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_GOAL_PROMPT_LENGTH } from "../../goals/goal-input-limits";

/** A question typed in the goal box goes on to the material as asked, so it takes the goal's length. */
export const MAX_MATERIAL_QUESTION_LENGTH = MAX_GOAL_PROMPT_LENGTH;
const MAX_QUESTION_SOURCES = 5;
const MIN_LANGUAGE_LENGTH = 2;
const MAX_LANGUAGE_LENGTH = 10;

export const materialQuestionInputSchema = z
  .object({
    language: z
      .string()
      .min(MIN_LANGUAGE_LENGTH)
      .max(MAX_LANGUAGE_LENGTH)
      .meta({ description: "The learner's language, for the answer" }),
    question: z.string().trim().min(1).max(MAX_MATERIAL_QUESTION_LENGTH),
    sourceIds: z
      .array(uuidSchema())
      .min(1)
      .max(MAX_QUESTION_SOURCES)
      .meta({ description: "The learner's own material to answer from (`POST /v1/uploads`)" }),
  })
  .strict()
  .meta({ id: "MaterialQuestionInput" });

export type MaterialQuestionInput = z.infer<typeof materialQuestionInputSchema>;

export type MaterialCitation = {
  page: number | null;
  title: string;
  unit: "page" | "section" | "slide";
};

export type MaterialQuestionAnswer = {
  answer: string;
  citations: MaterialCitation[];
  found: boolean;
};
