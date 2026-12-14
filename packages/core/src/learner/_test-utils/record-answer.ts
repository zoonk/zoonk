import { type LearnerAnswer, type RecordedLearnerAnswer } from "../record-learner-answer";
import { recordLearnerAnswers } from "../record-learner-answers";

export async function recordLearnerAnswer(input: LearnerAnswer): Promise<RecordedLearnerAnswer> {
  const [recorded] = await recordLearnerAnswers([input]);

  if (!recorded) {
    throw new Error("Expected the recorded answer");
  }

  return recorded;
}
