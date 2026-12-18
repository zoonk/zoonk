import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../../learner/contract";
import { activityBrainPowerSchema, missionMomentSchema } from "../../sessions/completion-contract";
import { progressCelebrationShape } from "../../sessions/progress-celebration";
import { onboardingMissionsSchema } from "../../onboarding-missions/onboarding-missions-contract";

/** Code keeps a drill to this many questions, so all its answers can be sent back. */
export const PATTERN_DRILL_SECONDS = 180;

export const MAX_DRILL_QUESTIONS = 10;
const MAX_DRILL_ANSWER_LENGTH = 200;

export const mistakePatternContentSchema = z.object({
  contrast: z.array(z.object({ example: z.string(), label: z.string() })),
  drill: z.array(
    z.object({
      answer: z.string(),
      feedback: z.string(),
      options: z.array(z.string()),
      sentence: z.string(),
      translation: z
        .string()
        .default("")
        .meta({
          description:
            "The sentence, answered, in the learner's language, shown under it so they know what it says. Empty when they learn the language they read the app in, and for drills written before it.",
        }),
    }),
  ),
  examples: z.array(
    z.object({ answer: z.string(), correctAnswer: z.string(), format: z.string() }),
  ),
  rule: z.string(),
});

export const mistakePatternViewSchema = mistakePatternContentSchema
  .extend({
    id: uuidSchema(),
    kind: z.enum(["pattern", "typos"]),
    occurrences: z
      .int()
      .min(0)
      .meta({ description: "How many of the recent mistakes it read show it" }),
    practiced: z.boolean(),
    title: z.string(),
  })
  .meta({ id: "MistakePattern" });

export type MistakePatternView = z.infer<typeof mistakePatternViewSchema>;

export const mistakePatternPracticeInputSchema = z
  .object({
    answers: z
      .array(z.string().max(MAX_DRILL_ANSWER_LENGTH))
      .max(MAX_DRILL_QUESTIONS)
      .meta({ description: "The option chosen for each drill question, in order" }),
    requestId: uuidSchema().meta({
      description:
        "The drill's own id, made when it starts. Sending the same pattern's drill again with it (a retry) returns what it already counted instead of counting it twice.",
    }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "MistakePatternPracticeInput" });

export type MistakePatternPracticeInput = z.infer<typeof mistakePatternPracticeInputSchema>;

export const mistakePatternPracticeResultSchema = z
  .object({
    ...progressCelebrationShape,
    brainPower: activityBrainPowerSchema,
    correct: z.int().min(0),
    missionMoment: missionMomentSchema.nullable(),
    onboardingMissions: onboardingMissionsSchema.nullable(),
    total: z.int().min(0),
  })
  .meta({ id: "MistakePatternPracticeResult" });

export type MistakePatternPracticeResult = z.infer<typeof mistakePatternPracticeResultSchema>;
