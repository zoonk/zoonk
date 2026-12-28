import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { activityAnswerSchema } from "../library/activities/activity-answer-schema";
import { idSchema } from "../library/steps/contract/content-schemas";

const MAX_SCREENS = 100;

const guess = z
  .strictObject({ optionId: idSchema.nullable(), stepId: uuidSchema() })
  .meta({
    description: "A revealed guess. A null option means the learner asked for the answer.",
    id: "LessonPlaceGuess",
  });

const example = z
  .strictObject({ shown: z.int().positive(), stepId: uuidSchema() })
  .meta({
    description:
      "How many lines of the worked example the learner has seen, or 1 for a drawing or a tool they've already played on an explanation",
    id: "LessonPlaceExample",
  });

const missing = z
  .strictObject({ pictureReady: z.boolean(), stepId: uuidSchema() })
  .meta({
    description:
      "A question needed after an incomplete finish. The picture arrived late if pictureReady is true. Otherwise the answer did not save.",
    id: "LessonPlaceMissing",
  });

const MAX_DRAFT_BYTES = 49_152;

export const practiceDraftSchema = z
  .strictObject({
    answer: activityAnswerSchema.nullable(),
    revision: z.int().positive(),
    shown: z.int().nonnegative().max(MAX_SCREENS),
    work: z.record(idSchema, z.string().max(MAX_DRAFT_BYTES)),
  })
  .refine((value) => new TextEncoder().encode(JSON.stringify(value)).length <= MAX_DRAFT_BYTES)
  .meta({
    description:
      "Unsubmitted inputs, authored hints seen and tool state for this step and round. Higher revisions replace earlier edits.",
    id: "PracticeDraft",
  });

export const lessonPlaceSchema = z
  .object({
    atMap: z.boolean().describe("Whether the learner reached the lesson map"),
    draft: practiceDraftSchema.optional(),
    examples: z.array(example).max(MAX_SCREENS),
    guesses: z.array(guess).max(MAX_SCREENS),
    missing: z.array(missing).max(MAX_SCREENS),
    retry: z
      .strictObject({
        draft: practiceDraftSchema.optional(),
        revision: z.int().positive(),
        round: z.int().min(0).max(1),
        stepId: uuidSchema(),
      })
      .meta({
        description:
          "Voluntary retry, independent of the furthest screen. A higher revision without a draft clears submitted edits.",
        id: "LessonPracticeRetry",
      })
      .optional(),
    round: z
      .int()
      .min(0)
      .max(1)
      .optional()
      .describe("Zero for a first visit, one for the end-of-lesson retry."),
    samples: z
      .array(uuidSchema())
      .max(MAX_SCREENS)
      .describe(
        "Writing screens where the learner requested a sample instead of submitting an answer",
      ),
    stepId: uuidSchema().describe("The furthest screen reached in the lesson"),
    view: z
      .enum(["bridge", "exercise", "debrief"])
      .optional()
      .describe("The view within a practice. A debrief needs a saved submission."),
  })
  .meta({
    additionalProperties: false,
    description:
      "Unscored progress across unfinished sittings this week. Saved answers take precedence.",
    id: "LessonPlace",
  });

export const lessonPlaceInputSchema = z
  .strictObject({ place: lessonPlaceSchema, runId: uuidSchema() })
  .meta({ id: "LessonPlaceInput" });
export const lessonPlaceResultSchema = z
  .object({ status: z.enum(["updated", "ignored"]) })
  .meta({ id: "LessonPlaceResult" });

export type LessonPlace = z.infer<typeof lessonPlaceSchema>;
export type LessonPlaceInput = z.infer<typeof lessonPlaceInputSchema>;
