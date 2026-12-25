import { randomUUID } from "node:crypto";
import { type GoalTutorLookUpRequest } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { claimLessonQuestionAnswer } from "../answer-lifecycle";
import { createLessonQuestion } from "../create-lesson-question";
import { lookUpTutorData } from "../look-up-tutor-data";
import { buddyTarget } from "./buddy-target";

/** Leaves the question's answer claimed, as while the buddy writes it. */
export async function askBuddy({
  goalId,
  question = "How am I doing?",
}: {
  goalId: string;
  question?: string;
}) {
  const created = await createLessonQuestion({
    input: { context: { kind: "plan" }, question, requestId: randomUUID() },
    target: buddyTarget(goalId),
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  const claimed = await claimLessonQuestionAnswer({ questionId: created.question.id });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return {
    analytics: claimed.claim.analytics,
    questionId: created.question.id,
    revision: claimed.claim.revision,
  };
}

export function lookUp(
  asked: { questionId: string; revision: number },
  request: Partial<GoalTutorLookUpRequest> & Pick<GoalTutorLookUpRequest, "what">,
) {
  return lookUpTutorData({ area: null, query: null, ...asked, ...request });
}
