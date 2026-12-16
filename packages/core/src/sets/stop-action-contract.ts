import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type ChallengeQuestionsRequest } from "../checkpoints/challenge-questions";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { answerTimeZoneSchema } from "../learner/contract";
import { type WritingSupplyInput } from "../library/items/writing-prompt-pool";
import { studyBlockOpeningSchema } from "../sessions/block-opening-contract";
import { completionStorySchema } from "../sessions/completion-story-contract";
import { type LessonBlockRefusal } from "../sessions/start-study-block";
import { type GoalNext, goalNextSchema, stopSchema } from "./set-contract";

export const deferMockBodySchema = z
  .object({
    day: z
      .int()
      .positive()
      .nullable()
      .optional()
      .describe(
        "The exam day being moved. Omit or send null only for a paper without a numbered day.",
      ),
    setId: uuidSchema(),
    timeZone: answerTimeZoneSchema.meta({
      description:
        "The device's IANA time zone for the day shown. Moving a paper does not change the saved zone.",
    }),
  })
  .strict()
  .meta({ id: "GoalMockDeferralInput" });

export type DeferMockInput = z.infer<typeof deferMockBodySchema> & { goalId: string };

export const skipStopBodySchema = z
  .object({
    setId: uuidSchema().meta({ description: "The `id` of the set the stop was read with" }),
    stopKey: z.string().min(1).meta({ description: "The stop's `key`" }),
    timeZone: answerTimeZoneSchema.meta({
      description:
        "The device's IANA time zone for the day shown. Skipping does not save a zone change.",
    }),
  })
  .strict()
  .meta({ id: "GoalStopSkipInput" });

export const startStopBodySchema = skipStopBodySchema
  .extend({
    afterWriting: z
      .boolean()
      .optional()
      .meta({
        description:
          "True once the run a `202` named has ended, whether or not it wrote everything: the stop then starts with the questions there are, when they're enough",
      }),
    timeZone: answerTimeZoneSchema.meta({
      description:
        "Starting a stop saves the device's IANA time zone unless study has already started in the goal's day.",
    }),
  })
  .meta({ id: "GoalStopStartInput" });

export const prepareGoalNextBodySchema = z
  .object({ timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "GoalNextPreparationInput" });

const changedStopSchema = z
  .object({ next: goalNextSchema, status: z.literal("changed") })
  .meta({
    description: "Nothing changed: the set or stop in the request is gone. `next` is what's there",
    id: "GoalStopChanged",
  });

export const startedStopSchema = z
  .discriminatedUnion("status", [
    z
      .object({
        next: goalNextSchema,
        opening: studyBlockOpeningSchema,
        status: z.literal("started"),
        stop: stopSchema,
      })
      .meta({ description: "The stop started, or goes on where it was", id: "GoalStopStarted" }),
    changedStopSchema,
  ])
  .meta({ id: "GoalStopStart" });

export const skippedStopSchema = z
  .discriminatedUnion("status", [
    z
      .object({
        next: goalNextSchema,
        status: z.literal("skipped"),
        story: completionStorySchema
          .nullable()
          .meta({
            description:
              "What skipping the set's last stop finished; its `completionId` is the set's id. Null while the set has stops left, for a review, and for a set in which nothing was done",
          }),
      })
      .meta({ id: "GoalStopSkipped" }),
    changedStopSchema,
  ])
  .meta({ id: "GoalStopSkip" });

/**
 * What a stop needs written before it can start. Nothing was created, claimed or counted, so the
 * same start runs again once it's written. A mock's paper is already owed as a follow-up.
 */
export type StopWriting =
  | { input: WritingSupplyInput; kind: "essay" }
  | { kind: "lesson"; lessonId: string }
  | { goalId: string; kind: "mock"; paper: string }
  | { kind: "questions"; request: Extract<ChallengeQuestionsRequest, { status: "start" }> };

export type StartStopInput = z.infer<typeof startStopBodySchema> & { goalId: string };

export type StartStopResult =
  | z.infer<typeof startedStopSchema>
  | WritingNeedsChoice
  | { refusal: LessonBlockRefusal; status: "lessonRefused" }
  | { status: "goalNotActive" | "notFound" | "plusRequired" | "unauthorized" }
  | { status: "signUpRequired" }
  /** It has no questions and nothing is writing them. It stays due, so the same start can be sent again. */
  | { status: "questionsNeeded" }
  | { status: "writingNeeded"; writing: StopWriting };

export type SkipStopInput = z.infer<typeof skipStopBodySchema> & { goalId: string };

export type SkipStopResult =
  | z.infer<typeof skippedStopSchema>
  | { status: "goalNotActive" | "notFound" | "notSkippable" | "unauthorized" };

export type PrepareGoalNextInput = z.infer<typeof prepareGoalNextBodySchema> & { goalId: string };

/** `needed` is an ask the caller starts the goal's preparation with, which ends the ask. */
export type PrepareGoalNextResult =
  | { guest: boolean; lessonsAskedAt: number; status: "needed"; userId: string }
  | { status: "goalNotActive" | "notFound" | "planNotReady" | "unauthorized" }
  | { next: GoalNext; status: "ready" };
