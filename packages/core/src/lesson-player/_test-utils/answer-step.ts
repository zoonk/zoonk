import { checkLessonStep } from "../check-lesson-step";
import { type LessonStepAnswer } from "../contract";

export function answerStep({
  runId,
  stepId,
  value,
}: {
  runId: string;
  stepId: string;
  value: LessonStepAnswer;
}) {
  return checkLessonStep({
    input: { answer: value, durationMs: 5000, runId, timeZone: "UTC" },
    stepId,
  });
}
