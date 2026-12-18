import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CASE_DECISIONS } from "../library/simulations/chapter-case-validate";
import { situationChoicesSchema } from "../library/simulations/situation-replay";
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
    description: "How many lines of the worked example the learner has seen",
    id: "LessonPlaceExample",
  });

const chapterCase = z
  .strictObject({ choices: situationChoicesSchema.max(CASE_DECISIONS.max), stepId: uuidSchema() })
  .meta({
    description: "A chapter case's confirmed decisions in order, empty after the introduction",
    id: "LessonPlaceCase",
  });

const missing = z
  .strictObject({ pictureReady: z.boolean(), stepId: uuidSchema() })
  .meta({
    description:
      "A question needed after an incomplete finish. The picture arrived late if pictureReady is true. Otherwise the answer did not save.",
    id: "LessonPlaceMissing",
  });

export const lessonPlaceSchema = z
  .strictObject({
    atMap: z.boolean().describe("Whether the learner reached the lesson map"),
    cases: z.array(chapterCase).max(MAX_SCREENS),
    examples: z.array(example).max(MAX_SCREENS),
    guesses: z.array(guess).max(MAX_SCREENS),
    missing: z.array(missing).max(MAX_SCREENS),
    samples: z
      .array(uuidSchema())
      .max(MAX_SCREENS)
      .describe(
        "Writing screens where the learner requested a sample instead of submitting an answer",
      ),
    stepId: uuidSchema().describe("The furthest screen reached in the lesson"),
  })
  .meta({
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
