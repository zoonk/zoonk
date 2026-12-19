import "server-only";
import { type LearningEvent } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { writingFeedbackSchema } from "../../library/activities/templates/short-writing";
import { lessonStepAnswerSchema } from "../contract";

const completion = z.strictObject({
  answer: lessonStepAnswerSchema,
  answeredAt: z.iso.datetime(),
  id: z.string(),
  retryOf: z.string().optional(),
  stepId: z.string(),
  writingFeedback: writingFeedbackSchema.optional(),
});

export type PracticeAnswer = z.infer<typeof completion>;

export function practiceAnswers(runs: readonly Pick<LearningEvent, "contentIds">[]) {
  return runs.flatMap(({ contentIds }) =>
    isJsonObject(contentIds)
      ? (z.array(completion).safeParse(contentIds.practiceAnswers).data ?? [])
      : [],
  );
}
