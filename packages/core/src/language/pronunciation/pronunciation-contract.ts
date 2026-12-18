import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../../learner/contract";
import {
  MAX_SPOKEN_ANSWER_DURATION_MS,
  micStartupMsSchema,
} from "../../library/language/spoken-answer-contract";
import { activityWeekBeatSchema } from "../../progress/studied-day-contract";
import { activityBrainPowerSchema, missionMomentSchema } from "../../sessions/completion-contract";
import { progressCelebrationShape } from "../../sessions/progress-celebration";
import { disputeIdSchema } from "../../spoken-takes/spoken-grade-contract";
import { onboardingMissionsSchema } from "../../onboarding-missions/onboarding-missions-contract";

const sentencePieceSchema = z
  .object({
    focus: z.boolean().meta({ description: "This piece is the word to practice" }),
    text: z.string(),
  })
  .meta({ id: "PronunciationSentencePiece" });

const pronunciationSentenceSchema = z
  .object({
    audioUrl: z.string().nullable().meta({ description: "A native speaker reading the sentence" }),
    id: uuidSchema().meta({ description: "The review's id" }),
    pieces: z
      .array(sentencePieceSchema)
      .meta({
        description:
          "The sentence to say, split around each occurrence of the word; joined, they are the sentence exactly",
      }),
    respelling: z
      .string()
      .nullable()
      .meta({ description: "How to say the word, spelled for the learner's language" }),
    romanization: z.string().nullable().meta({ description: "The sentence's romanization" }),
    tip: z
      .string()
      .nullable()
      .meta({ description: "The sound speakers of the learner's language tend to get wrong" }),
    word: z.string().meta({ description: "The word to practice" }),
  })
  .meta({ id: "PronunciationReviewSentence" });

export const pronunciationReviewsViewSchema = z
  .object({
    goalId: uuidSchema(),
    language: z.string().meta({ description: "The language the sentences are in" }),
    nextDay: z
      .object({
        count: z
          .number()
          .int()
          .min(1)
          .meta({ description: "How many hard words come back that day" }),
        day: z.iso.date().meta({ description: "The learner's local day the next words come back" }),
      })
      .nullable()
      .meta({
        description:
          "With nothing due now: the next day hard words come back and how many; null when nothing is scheduled",
      }),
    sentences: z
      .array(pronunciationSentenceSchema)
      .meta({ description: "Sentences due today, at most a round's worth" }),
  })
  .meta({ id: "PronunciationReviews" });

export type PronunciationReviewsView = z.infer<typeof pronunciationReviewsViewSchema>;

export const pronunciationAnswerFieldsSchema = z
  .object({
    attemptId: uuidSchema().meta({
      description:
        "ID for this recording. A retry after grading returns the saved result without using more help. While grading is in progress, a retry can return 429.",
    }),
    durationMs: z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_SPOKEN_ANSWER_DURATION_MS)
      .meta({ description: "How long the learner spoke, in milliseconds" }),
    goalId: uuidSchema().meta({
      description: "The goal the round is for, as its completion names it",
    }),
    micStartupMs: micStartupMsSchema,
    roundId: uuidSchema().meta({
      description: "Groups the answers of one round, for its completion",
    }),
    timeZone: answerTimeZoneSchema,
  })
  .strict();

export type PronunciationAnswerFields = z.infer<typeof pronunciationAnswerFieldsSchema>;

const gradedSentencePieceSchema = z
  .object({
    heard: z
      .string()
      .nullable()
      .meta({ description: "What we heard in the word's place; null when right or not heard" }),
    status: z
      .enum(["correct", "different", "missed"])
      .nullable()
      .meta({ description: "How the word was heard; null for the rest of the sentence" }),
    text: z.string(),
  })
  .meta({ id: "PronunciationGradedPiece" });

export const pronunciationAnswerGradeSchema = z
  .object({
    attemptId: uuidSchema(),
    disputeId: disputeIdSchema,
    isCorrect: z
      .boolean()
      .meta({ description: "Every occurrence of the word was heard as expected" }),
    pieces: z
      .array(gradedSentencePieceSchema)
      .meta({ description: "The sentence's pieces, each occurrence of the word with its grade" }),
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
    onboardingMissions: onboardingMissionsSchema.nullable(),
    total: z.int().min(0),
    week: activityWeekBeatSchema.nullable(),
  })
  .meta({ id: "PronunciationRoundResult" });

export type PronunciationRoundResult = z.infer<typeof pronunciationRoundResultSchema>;
