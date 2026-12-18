import { getCallWritingKey } from "@zoonk/core/language/conversations/call-writing-contract";
import {
  type ConversationReview,
  type ConversationReviewInput,
  type ConversationReviewOutcome,
} from "@zoonk/core/language/conversations/conversation-review";
import { getWorkflowMetadata } from "workflow";
import { startOnce } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { callContentWorkflow } from "./call-content-workflow";
import { callMemoryWorkflow, getCallMemoryToken } from "./call-memory-workflow";
import {
  checkObjectivesStep,
  claimReviewStep,
  endReviewedCallStep,
  findNextCallWritingStep,
  scoreCallStep,
  settleReviewStep,
  writeReviewStep,
} from "./steps/conversation-review-steps";

/**
 * One model call per step: an exam's score runs alongside the objective check, and a practice
 * call's feedback, which says which objectives were met, after it. A failed step retries alone.
 */
async function reviewCall(
  input: ConversationReviewInput & { runId: string },
): Promise<ConversationReview | null> {
  const [objectivesMet, score] = await Promise.all([
    checkObjectivesStep(input),
    scoreCallStep(input),
  ]);

  return objectivesMet && score ? writeReviewStep({ ...input, objectivesMet, score }) : null;
}

/**
 * Decided from the settled call, so a replay after the settle still writes the next mock or task
 * card, and only a task's first try waits.
 */
async function writeNextCall({ conversationId, userId }: ConversationReviewInput) {
  const writing = await findNextCallWritingStep({ conversationId, userId });

  if (writing) {
    await startOnce(callContentWorkflow, [writing], getCallWritingKey(writing));
  }
}

export async function conversationReviewWorkflow(
  input: ConversationReviewInput,
): Promise<ConversationReviewOutcome> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  const claim = await claimReviewStep({ ...input, runId });

  if (claim.status === "settled") {
    return { onboardingFinished: [], progress: null, status: "completed", won: false };
  }

  if (claim.status !== "owner") {
    return claim;
  }

  await endReviewedCallStep(input.connectionId);

  const review = await reviewCall({ ...input, runId }).catch(async (error: unknown) => {
    await reportFromWorkflow("Reviewing a call failed", { error });
    return null;
  });

  const outcome = await settleReviewStep({ ...input, review, runId });

  // oxlint-disable-next-line zoonk/no-silent-catch -- The next call is written on its writing key whenever the learner or session preparation starts it.
  await writeNextCall(input).catch(() => null);

  // Not owed with oweFollowUps: that would store the transcript, which calls never keep.
  const { conversationId, timeZone, turns, userId } = input;

  await startOnce(
    callMemoryWorkflow,
    [{ conversationId, timeZone, turns, userId }],
    getCallMemoryToken(conversationId),
  ).catch((error: unknown) => reportFromWorkflow("Starting a call's memory failed", { error }));

  return outcome;
}
