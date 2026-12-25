import { type GoalTutorLookUpRequest } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { lookUpTutorData } from "../look-up-tutor-data";
import { askQuestion, claimAnswer } from "./ask-question";
import { buddyTarget } from "./buddy-target";

/** Leaves the question's answer claimed, as while the buddy writes it. */
export async function askBuddy({
  goalId,
  question = "How am I doing?",
}: {
  goalId: string;
  question?: string;
}) {
  const created = await askQuestion({
    context: { kind: "plan" },
    question,
    target: buddyTarget(goalId),
  });

  const claimed = await claimAnswer(created.id);

  return { analytics: claimed.analytics, questionId: created.id, revision: claimed.revision };
}

export function lookUp(
  asked: { questionId: string; revision: number },
  request: Partial<GoalTutorLookUpRequest> & Pick<GoalTutorLookUpRequest, "what">,
) {
  return lookUpTutorData({ area: null, query: null, ...asked, ...request });
}
