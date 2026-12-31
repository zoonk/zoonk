import { z } from "zod";
import { type ChallengeQuestionsRequest } from "../checkpoints/challenge-questions";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { answerTimeZoneSchema } from "../learner/contract";
import { type WritingSupplyInput } from "../library/items/writing-prompt-pool";
import { studyBlockOpeningSchema } from "../sessions/block-opening-contract";
import { completionStorySchema } from "../sessions/completion-story-contract";
import { type LessonBlockRefusal } from "../sessions/start-study-block";
import { type GoalNext, goalNextSchema, stopSchema } from "./goal-next-contract";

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
    stopKey: z.string().min(1).describe("The mock's `key`"),
    timeZone: answerTimeZoneSchema.meta({
      description:
        "The device's IANA time zone for the day shown. Moving a paper does not change the saved zone.",
    }),
  })
  .strict()
  .meta({ id: "GoalMockDeferralInput" });

export type DeferMockInput = z.infer<typeof deferMockBodySchema> & { goalId: string };

const stopKeySchema = z.string().min(1).meta({ description: "The stop's `key`" });

export const skipStopBodySchema = z
  .object({
    scope: z
      .enum(["stop", "topic"])
      .optional()
      .meta({
        description:
          "`topic`: every lesson left on the topic a lesson is about, which then count as known. Accepted while the stop's `canSkipTopic` is true, and `changed` otherwise. Leave it out to skip the one stop",
      }),
    stopKey: stopKeySchema,
    timeZone: answerTimeZoneSchema.meta({
      description:
        "The device's IANA time zone for the day shown. Skipping does not save a zone change.",
    }),
  })
  .strict()
  .meta({ id: "GoalStopSkipInput" });

export const startStopBodySchema = z
  .object({
    afterWriting: z
      .boolean()
      .optional()
      .meta({
        description:
          "True once the run a `202` named has ended, whether or not it wrote everything: the stop then starts with the questions there are, when they're enough",
      }),
    stopKey: stopKeySchema,
    timeZone: answerTimeZoneSchema.meta({
      description:
        "Starting a stop saves the device's IANA time zone unless study has already started in the goal's day.",
    }),
  })
  .strict()
  .meta({ id: "GoalStopStartInput" });

export const prepareGoalNextBodySchema = z
  .object({ timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "GoalNextPreparationInput" });

export const startStopQuerySchema = z.object({
  view: z
    .enum(["opening"])
    .optional()
    .meta({
      description:
        "`opening` answers a start with only the screen that opens the stop (`opened`), without what comes next, which takes longer to work out. Leave it out for both (`started`)",
    }),
});

const changedStopSchema = z
  .object({ next: goalNextSchema, status: z.literal("changed") })
  .meta({
    description: "Nothing changed: the stop in the request is gone or over. `next` is what's there",
    id: "GoalStopChanged",
  });

const stopWithNextSchema = z
  .object({
    next: goalNextSchema,
    opening: studyBlockOpeningSchema,
    status: z.literal("started"),
    stop: stopSchema,
  })
  .meta({ description: "The stop started, or goes on where it was", id: "GoalStopStarted" });

const openedStopSchema = z
  .object({ opening: studyBlockOpeningSchema, status: z.literal("opened") })
  .meta({
    description:
      "The stop started, or goes on where it was. Only a request with `view=opening` gets it",
    id: "GoalStopOpened",
  });

export const startedStopSchema = z
  .discriminatedUnion("status", [stopWithNextSchema, changedStopSchema, openedStopSchema])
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
              "What skipping the block's last stop finished. Null while the block has stops left, for a review, and for a block in which nothing was done",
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

export type StopNotStarted =
  | z.infer<typeof changedStopSchema>
  | WritingNeedsChoice
  | { refusal: LessonBlockRefusal; status: "lessonRefused" }
  | { status: "goalNotActive" | "notFound" | "plusRequired" | "unauthorized" }
  | { status: "signUpRequired" }
  /** It has no questions and nothing is writing them. It stays due, so the same start can be sent again. */
  | { status: "questionsNeeded" }
  | { status: "writingNeeded"; writing: StopWriting };

export type StartStopResult = StopNotStarted | z.infer<typeof stopWithNextSchema>;

export type OpenStopResult = StopNotStarted | z.infer<typeof openedStopSchema>;

export type SkipStopInput = z.infer<typeof skipStopBodySchema> & { goalId: string };

export type SkipStopResult =
  | z.infer<typeof skippedStopSchema>
  | { status: "goalNotActive" | "notFound" | "unauthorized" };

export type PrepareGoalNextInput = z.infer<typeof prepareGoalNextBodySchema> & { goalId: string };

/** `needed` is an ask the caller starts the goal's preparation with, which ends the ask. */
export type PrepareGoalNextResult =
  | { guest: boolean; lessonsAskedAt: number; status: "needed"; userId: string }
  | { status: "goalNotActive" | "notFound" | "planNotReady" | "unauthorized" }
  | { next: GoalNext; status: "ready" };
