import { type ContentAnalytics } from "../../_shared/content-analytics";
import { startOnce, waitForRun } from "../../_shared/run-token";
import {
  type AnswerProblemInput,
  answerProblemWorkflow,
  getAnswerToken,
} from "./answer-problem-workflow";
import { findGoalAnswerStep } from "./steps/answer-steps";

export function startAnswer(input: AnswerProblemInput): Promise<string> {
  return startOnce(answerProblemWorkflow, [input], getAnswerToken(input.target));
}

/** A goal's plan is its answer's chapter, so the plan waits until that chapter has its lessons. */
export async function waitForGoalAnswer({
  analytics,
  goalId,
}: {
  analytics: ContentAnalytics;
  goalId: string;
}): Promise<void> {
  const answer = await findGoalAnswerStep(goalId);

  if (!answer || answer.course.status === "completed") {
    return;
  }

  const runId = await startAnswer({ analytics, target: answer.target });

  if (!(await waitForRun(runId, "1s"))) {
    throw new Error("The lessons that answer this problem couldn't be named.");
  }
}
