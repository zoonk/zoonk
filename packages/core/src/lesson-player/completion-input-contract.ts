import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";
import { lessonOrderSchema } from "../profile/lens/lens-contract";
import { lessonRunIdSchema } from "./_utils/lesson-run-id";

const MAX_LEFT_OUT_STEPS = 200;

export const libraryLessonCompletionInputSchema = z
  .object({
    dismissPlacementOffer: z.boolean().optional(),
    orderOverride: lessonOrderSchema
      .nullable()
      .optional()
      .meta({
        description:
          "Set only for a lesson with explanations linked to its decisions, finished without the quick check: the order the learner switched it to before answering its first acting screen and kept to the end, or null when they kept the goal's order. Omitted for any other lesson. Counted once, on the lesson's first finish, toward the goal's order",
      }),
    runId: lessonRunIdSchema,
    skippedWritingStepIds: z
      .array(uuidSchema())
      .max(MAX_LEFT_OUT_STEPS)
      .optional()
      .meta({
        description:
          'Typed-answer screens skipped in this run with "I don\'t know yet" or "Can\'t write now", in any lesson. Recorded on completion without grading or an answer verdict; does not skip other screens or future runs',
      }),
    timeZone: answerTimeZoneSchema,
    unplayableStepIds: z
      .array(uuidSchema())
      .max(MAX_LEFT_OUT_STEPS)
      .optional()
      .meta({
        description:
          "Screens this app version can't show, such as a step kind or a code language added after it was built, that the learner passed with Continue. They aren't needed for completion and get no grade, answer or mistake",
      }),
  })
  .strict()
  .meta({ id: "LibraryLessonCompletionInput" });

export type LibraryLessonCompletionInput = z.infer<typeof libraryLessonCompletionInputSchema>;
