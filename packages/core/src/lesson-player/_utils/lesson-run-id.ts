import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const lessonRunIdSchema = uuidSchema().meta({
  description: "The lesson run returned by the start, which answers count toward",
});

export const earlyAnswerTimeSchema = z.iso
  .datetime()
  .optional()
  .describe(
    "When the answer was given, only for one given before the lesson's start gave a run. One from before the learner last finished the lesson is refused, and a later correction to the question doesn't count it wrong.",
  );
