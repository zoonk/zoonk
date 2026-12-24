import { type WorkAnswer } from "@zoonk/db";
import { z } from "zod";
import { TRUE_FALSE } from "../work/question-choices";
import { readSavedAnswer } from "../work/saved-answer";
import { type TalliedAnswer } from "./tally-test";

const pickedSchema = z.union([
  z.object({ isTrue: z.boolean() }).transform(({ isTrue }) => TRUE_FALSE.indexOf(isTrue)),
  z.object({ selectedIndex: z.int() }).transform(({ selectedIndex }) => selectedIndex),
]);

export function toTallied(enrollmentId: string, answer: WorkAnswer): TalliedAnswer {
  return {
    enrollmentId,
    picked: pickedSchema.safeParse(readSavedAnswer(answer.answer).given).data ?? null,
    points: answer.points,
    questionId: answer.questionKey,
    verdict: answer.verdict,
  };
}
