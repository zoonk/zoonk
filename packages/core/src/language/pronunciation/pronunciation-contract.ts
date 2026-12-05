import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../../learner/contract";
import { activityBrainPowerSchema, missionMomentSchema } from "../../sessions/completion-contract";
import { progressCelebrationShape } from "../../sessions/progress-celebration";

const MAX_WORD_RECORDING_MS = 30_000;

const pronunciationWordSchema = z
  .object({
    audioUrl: z.string().nullable().meta({ description: "A native speaker's recording" }),
    id: uuidSchema().meta({ description: "The review's id" }),
    respelling: z
      .string()
      .nullable()
      .meta({ description: "How to say it, spelled for the learner's language" }),
    romanization: z.string().nullable(),
    tip: z
      .string()
      .nullable()
      .meta({ description: "The sound speakers of the learner's language tend to get wrong" }),
    word: z.string(),
  })
  .meta({ id: "PronunciationReviewWord" });

export const pronunciationReviewsViewSchema = z
  .object({
    goalId: uuidSchema(),
    language: z.string().meta({ description: "The language the words are in" }),
    nextDay: z
      .object({
        count: z.number().int().min(1).meta({ description: "How many words come back that day" }),
        day: z.iso.date().meta({ description: "The learner's local day the next words come back" }),
      })
      .nullable()
      .meta({
        description:
          "With no word due now: the next day words come back and how many; null when nothing is scheduled",
      }),
    words: z
      .array(pronunciationWordSchema)
      .meta({ description: "Words due today, at most a round's worth" }),
  })
  .meta({ id: "PronunciationReviews" });

export type PronunciationReviewsView = z.infer<typeof pronunciationReviewsViewSchema>;

export const pronunciationAnswerFieldsSchema = z
  .object({
    durationMs: z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_WORD_RECORDING_MS)
      .meta({ description: "How long the learner spoke, in milliseconds" }),
    goalId: uuidSchema().meta({
      description: "The goal the round is for, as its completion names it",
    }),
    roundId: uuidSchema().meta({
      description: "Groups the answers of one round, for its completion",
    }),
    timeZone: answerTimeZoneSchema,
  })
  .strict();

export type PronunciationAnswerFields = z.infer<typeof pronunciationAnswerFieldsSchema>;

export const pronunciationAnswerGradeSchema = z
  .object({
    attemptId: uuidSchema(),
    isCorrect: z.boolean().meta({ description: "The word was heard as expected" }),
    transcript: z.string().meta({ description: "What we heard" }),
  })
  .meta({ id: "PronunciationAnswerGrade" });

export type PronunciationAnswerGrade = z.infer<typeof pronunciationAnswerGradeSchema>;

export const pronunciationRoundInputSchema = z
  .object({ goalId: uuidSchema(), timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "PronunciationRoundInput" });

export type PronunciationRoundInput = z.infer<typeof pronunciationRoundInputSchema>;

export const pronunciationRoundResultSchema = z
  .object({
    ...progressCelebrationShape,
    brainPower: activityBrainPowerSchema,
    correct: z.int().min(0),
    missionMoment: missionMomentSchema.nullable(),
    total: z.int().min(0),
  })
  .meta({ id: "PronunciationRoundResult" });

export type PronunciationRoundResult = z.infer<typeof pronunciationRoundResultSchema>;
