import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { levelTestOutLevelSchema } from "../../language/level-test/level-test-contract";
import { tapAnswerSchema } from "../../sessions/tap-answer-contract";
import { answerTimeZoneSchema, itemAnswerInputSchema } from "../contract";

export const testOutScopeSchema = z
  .union([
    z
      .object({ chapterId: uuidSchema().meta({ description: "A chapter in the goal's plan" }) })
      .strict(),
    z
      .object({
        level: levelTestOutLevelSchema.meta({
          description: "A level of a language goal's language",
        }),
      })
      .strict(),
  ])
  .meta({
    description: "What the test covers: a chapter's topics, or a language level's",
    id: "TestOutScope",
  });

export type TestOutScope = z.infer<typeof testOutScopeSchema>;

export const testOutAnswerInputSchema = itemAnswerInputSchema
  .extend({ answer: tapAnswerSchema, timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "TestOutAnswerInput" });

export type TestOutAnswerInput = z.infer<typeof testOutAnswerInputSchema>;
