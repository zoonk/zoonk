import "server-only";
import { claimModelGrade } from "../../learner/_utils/model-grading";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import {
  type LessonAnswerVerdict,
  asksModel,
  gradeLessonAnswer,
  isUnlistedReply,
} from "./grade-lesson-answer";
import { type findPlayableStepRow } from "./lesson-rows";
import { loadSentReplies } from "./sent-replies";
import { excuseUncheckedAnswer } from "./unchecked-answers";

/**
 * A written answer or a reply no listed answer matches claims one of the screen's model grades
 * before the call, only when the answer will be recorded. A reply no model checked is excused, so
 * the lesson still completes without it.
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
  run: { id: string; startedAt: Date };
  savedIsCorrect?: boolean;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<LessonAnswerVerdict | null> {
  const unlistedReply = isUnlistedReply({ answer, lesson: row.lesson, step });

  const useModel =
    isRecorded &&
    asksModel({ answer, lesson: row.lesson, step }) &&
    (await claimModelGrade({ question: { stepId: step.id }, userId }));

  const verdict = await gradeLessonAnswer({
    answer,
    lesson: row.lesson,
    savedIsCorrect,
    sentReplies:
      useModel && unlistedReply
        ? await loadSentReplies({ row, until: run.startedAt, userId })
        : undefined,
    step,
    useModel,
    userId,
  });

  if (verdict && isRecorded && unlistedReply && !verdict.checked) {
    await excuseUncheckedAnswer({ runId: run.id, stepId: row.id });
  }

  return verdict;
}
