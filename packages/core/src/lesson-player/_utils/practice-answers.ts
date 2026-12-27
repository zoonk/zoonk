import "server-only";
import { type LearningEvent } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { writingFeedbackSchema } from "../../library/activities/activity-readings";
import { sketchDetailsSchema } from "../../library/activities/sketch-contract";
import { lessonStepAnswerSchema } from "../contract";

const completion = z.strictObject({
  answer: lessonStepAnswerSchema,
  answeredAt: z.iso.datetime(),
  id: z.string(),
  retryOf: z.string().optional(),
  sketchDetails: sketchDetailsSchema.optional(),
  stepId: z.string(),
  writingFeedback: z
    .unknown()
    .transform((value) => writingFeedbackSchema.safeParse(value).data)
    .optional(),
});

export type PracticeAnswer = z.infer<typeof completion>;

export function practiceAnswers(runs: readonly Pick<LearningEvent, "contentIds">[]) {
  return runs.flatMap(({ contentIds }) =>
    isJsonObject(contentIds) && Array.isArray(contentIds.practiceAnswers)
      ? // One on a tool that's gone never takes the others with it.
        contentIds.practiceAnswers.flatMap((answer) => completion.safeParse(answer).data ?? [])
      : [],
  );
}
