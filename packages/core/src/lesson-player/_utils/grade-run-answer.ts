import "server-only";
import { claimModelGrade } from "../../learner/_utils/model-grading";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type LessonAnswerVerdict, gradeLessonAnswer } from "./grade-lesson-answer";
import { type findPlayableStepRow } from "./lesson-rows";
import { excuseUncheckedAnswer } from "./unchecked-answers";

/**
 * A written answer claims one of the screen's model grades before the call, only when the answer
 * will be recorded. An answer no model checked is excused, so the lesson still completes without it.
 */
export async function gradeRunAnswer({
  answer,
  isRecorded,
  row,
  run,
  savedIsCorrect,
  step,
  userId,
}: {
  answer: LessonStepAnswer;
  isRecorded: boolean;
  row: NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;
  run: { id: string };
  savedIsCorrect?: boolean;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<LessonAnswerVerdict | null> {
  const useModel =
    step.kind === "typedAnswer" &&
    isRecorded &&
    (await claimModelGrade({ question: { stepId: step.id }, userId }));

  const verdict = await gradeLessonAnswer({
    answer,
    lesson: row.lesson,
    savedIsCorrect,
    step,
    useModel,
    userId,
  });

  if (verdict && isRecorded && !verdict.checked) {
    await excuseUncheckedAnswer({ runId: run.id, stepId: row.id, userId });
  }

  return verdict;
}
