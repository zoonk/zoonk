import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** Practice holds ten questions at most, so a rule's new ones leave room for the mistakes that share it. */
export const MAX_RULE_QUESTIONS = 5;

/** `asked` is set by the first answer: a miss goes on in the notebook as any mistake does. */
const ruleQuestionSchema = z.object({
  answer: z.string(),
  asked: z.boolean().default(false),
  feedback: z.string(),
  id: uuidSchema(),
  options: z.array(z.string()),
  sentence: z.string(),
  translation: z.string().default(""),
});

export type RuleQuestion = z.infer<typeof ruleQuestionSchema>;

const ruleContrastSchema = z.array(z.object({ example: z.string(), label: z.string() }));

export const mistakePatternContentSchema = z.object({
  contrast: ruleContrastSchema,
  drill: z.array(ruleQuestionSchema),
  rule: z.string(),
});

export type MistakePatternContent = z.infer<typeof mistakePatternContentSchema>;

export const mistakeRuleSchema = z
  .object({
    contrast: ruleContrastSchema.meta({ description: "The rule's forms side by side" }),
    id: uuidSchema(),
    mistakeIds: z
      .array(uuidSchema())
      .meta({
        description: "The mistakes in this response that share it; none is under two rules",
      }),
    rule: z.string(),
    title: z.string(),
  })
  .meta({
    description:
      "What several language mistakes have in common: a rule the learner hasn't got yet, or that they were only typos",
    id: "MistakeRule",
  });

export type MistakeRule = z.infer<typeof mistakeRuleSchema>;
