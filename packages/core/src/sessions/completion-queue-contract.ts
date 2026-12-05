import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { USAGE_PERIODS } from "../entitlements/contract";
import { type StudyBlockView } from "./_utils/session-view";
import { alternativeStudyBlockPositionSchema, studyBlockSchema } from "./block-view-contract";
import { openStudyBlockInputSchema } from "./open-block-contract";
import { type SessionMinutes, sessionMinutesSchema } from "./session-minutes";

const countSchema = z.number().int().nonnegative();

const studyDayProgressSchema = z
  .object({
    catchUp: z
      .object({
        doneToday: countSchema.meta({
          description:
            "Carried lessons completed since the session's learner-local day began. A lesson the learner tested out of leaves `lessonsLeft` without counting here.",
        }),
        lessonsLeft: countSchema.meta({
          description:
            "Carried lessons still to do, the same number Today counts as lessons to catch up.",
        }),
      })
      .nullable()
      .meta({
        description:
          "The lessons earlier days left (the plan's latest missed-days change, the same lessons Today counts as behind). It holds what the completion read and doesn't change after it. Null when nothing is carried, on a welcome-back session, or when none are left and none were caught up today. `lessonsLeft` 0 with `doneToday` above 0 means every carried lesson is done.",
      }),
    lead: z
      .enum(["done", "left", "open", "complete"])
      .meta({
        description:
          "Where the day stands: `done` while the blocks done (`sessionBar.completed`) are no more than the blocks left (the midpoint included); `left` once past the midpoint; `open` while the day holds time for lessons not on the queue yet, so it has no honest total; `complete` once the day first finished.",
      }),
    lessonsComing: z
      .boolean()
      .meta({
        description:
          "On `open`, whether the held lessons are being written now and join the queue on their own. False when they wait for the learner to ask for them, and outside `open`.",
      }),
    percent: z
      .number()
      .int()
      .min(0)
      .max(100)
      .nullable()
      .meta({
        description:
          "The share of the day's counted blocks done (`sessionBar`), floored: 0–99 until the day first finishes and 100 only on `complete`. Null on `open` and when no block counts. Every counted block weighs the same, so it agrees with `sessionBar`'s count.",
      }),
  })
  .meta({ description: "Today's session progress after this block.", id: "StudyDayProgress" });

export type StudyDayProgress = z.infer<typeof studyDayProgressSchema>;

const heldStartSchema = z.object({
  limit: z.object({
    availableAt: z.iso.datetime().nullable(),
    limit: countSchema,
    period: z.enum(USAGE_PERIODS),
    resource: z.literal("lessonStart"),
    tier: z.enum(["free", "guest", "plus"]),
  }),
  status: z.literal("limitReached"),
});

export const studyNextHoldSchema = heldStartSchema
  .nullable()
  .meta({
    description:
      "The lesson-start cap holding the selected next block, or null when it is not held by that cap or there is no next block.",
    id: "StudyNextHold",
  });

const nextStartAvailabilitySchema = z
  .discriminatedUnion("status", [z.object({ status: z.literal("allowed") }), heldStartSchema])
  .meta({ id: "StudyNextStartAvailability" });

export type NextStartAvailability = z.infer<typeof nextStartAvailabilitySchema>;
export type HeldStart = z.infer<typeof heldStartSchema>;

export function getNextHold(availability: NextStartAvailability | undefined): HeldStart | null {
  return availability?.status === "limitReached" ? availability : null;
}

export type StudyCompletionQueue = {
  alternativePosition: number | null;
  blocks: StudyBlockView[];
  dayProgress: StudyDayProgress;
  minutes: SessionMinutes;
  deferredLessonsCount: number;
  sessionId: string;
  goalId: string | null;
  localDate: string;
  finishedChapterId: string | null;
  held: HeldStart | null;
  next: {
    availability?: NextStartAvailability;
    block: StudyBlockView;
    target: { blockId: string; kind: "block" };
    opensInPlayer: boolean;
  } | null;
  nextBlockId: string | null;
  sessionBar: { completed: number; total: number };
  sessionCompleted: boolean;
};

export const studyCompletionQueueSchema = z
  .object({
    alternativePosition: alternativeStudyBlockPositionSchema,
    blocks: z
      .array(studyBlockSchema)
      .meta({
        description:
          "The authoritative queue after completion. A completion may shorten or extend its unstarted lesson tail to fit today's time.",
      }),
    dayProgress: studyDayProgressSchema,
    deferredLessonsCount: countSchema.meta({
      description:
        "Lessons moved from the unstarted tail to a later study day by this completion. Persisted with the completion and replayed on retries. Zero when nothing moved.",
    }),
    finishedChapterId: uuidSchema().nullable(),
    goalId: uuidSchema().nullable(),
    held: studyNextHoldSchema,
    localDate: z.iso.date().meta({ description: "The saved session's learner-local calendar day" }),
    minutes: sessionMinutesSchema,
    next: z
      .object({
        availability: nextStartAvailabilitySchema.optional(),
        block: studyBlockSchema,
        opensInPlayer: z.boolean(),
        target: openStudyBlockInputSchema.shape.target.options[1],
      })
      .nullable(),
    nextBlockId: uuidSchema().nullable(),
    sessionBar: z
      .object({ completed: countSchema, total: countSchema })
      .meta({
        description: "Completed day blocks and total day blocks not skipped, excluding extra work.",
      }),
    sessionCompleted: z
      .boolean()
      .meta({
        description:
          "Whether nothing is left to play: the session is completed and no block is next. A finished day with extra work next stays false; dayProgress says the day is complete.",
      }),
    sessionId: uuidSchema(),
  })
  .meta({ id: "StudyCompletionQueue" });
