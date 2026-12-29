import { type GoalTutorLookUpRequest } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { completeLessonQuestionAnswer } from "../answer-lifecycle";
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

export const BUDDY_ANSWER = "Prepared it: nothing changes until you confirm it on the card.";

/** Ends the answer `askBuddy` left claimed, so the learner can ask again. */
export async function endBuddyAnswer(asked: Awaited<ReturnType<typeof askBuddy>>) {
  await completeLessonQuestionAnswer({
    ...asked,
    answer: BUDDY_ANSWER,
    finishReason: "stop",
    generatedAt: new Date().toISOString(),
    model: "google/gemini-3.8-flash",
    promptVersion: "goal-tutor-test",
    provider: "google",
    runId: "run-goal-tutor",
  });
}
