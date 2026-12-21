import "server-only";
import { type LearningEvent } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { writingFeedbackSchema } from "../../library/activities/activity-readings";
import { sketchAssessmentSchema } from "../../library/activities/sketch-contract";
import { lessonStepAnswerSchema } from "../contract";

const completion = z.strictObject({
  answer: lessonStepAnswerSchema,
  answeredAt: z.iso.datetime(),
  id: z.string(),
  retryOf: z.string().optional(),
  sketchAssessment: sketchAssessmentSchema.optional(),
  stepId: z.string(),
  writingFeedback: z
    .unknown()
    .transform((value) => writingFeedbackSchema.safeParse(value).data)
    .optional(),
});

export type PracticeAnswer = z.infer<typeof completion>;

export function practiceAnswers(runs: readonly Pick<LearningEvent, "contentIds">[]) {
  return runs.flatMap(({ contentIds }) =>
    isJsonObject(contentIds)
      ? (z.array(completion).safeParse(contentIds.practiceAnswers).data ?? [])
      : [],
  );
}
