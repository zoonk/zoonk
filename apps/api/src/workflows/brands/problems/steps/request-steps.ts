import { runUnderHold } from "@zoonk/ai/provenance/hold";
import { findRequestAnswer } from "@zoonk/core/brands/problems/get-brand-request";
import {
  joinMatch,
  linkHelpingProducts,
  readLatestProblem,
  saveProblem,
} from "@zoonk/core/brands/problems/save-problem";
import {
  completeRequest,
  failRequest,
  readRequest,
  recordRequestRun,
} from "@zoonk/core/brands/problems/understand-request";
import { type GoalUnderstandingStepName } from "@zoonk/core/library/generation/generation-steps";
import { type WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { createStepStream, progressStep } from "../../../_shared/stream-status";

type RequestStreamStep = GoalUnderstandingStepName | typeof WORKFLOW_ERROR_STEP;

export const requestProgressStep = progressStep<RequestStreamStep>;

export async function recordRequestRunStep(input: Parameters<typeof recordRequestRun>[0]) {
  "use step";

  await using stream = createStepStream<RequestStreamStep>();
  await stream.status({ entityId: input.draftId, status: "started", step: "readGoal" });

  return await recordRequestRun(input);
}

export async function readRequestStep(draftId: string, holdId: string | null) {
  "use step";
  return runUnderHold(holdId, () => readRequest(draftId));
}

export async function readLatestProblemStep(input: Parameters<typeof readLatestProblem>[0]) {
  "use step";
  return readLatestProblem(input);
}

export async function saveProblemStep(input: Parameters<typeof saveProblem>[0]) {
  "use step";
  return saveProblem(input);
}

export async function joinMatchStep(input: Parameters<typeof joinMatch>[0]) {
  "use step";
  return joinMatch(input);
}

export async function linkHelpingProductsStep(input: Parameters<typeof linkHelpingProducts>[0]) {
  "use step";
  await linkHelpingProducts(input);
}

export async function completeRequestStep(input: Parameters<typeof completeRequest>[0]) {
  "use step";
  return completeRequest(input);
}

export async function failRequestStep(draftId: string) {
  "use step";
  await failRequest(draftId);
}

export async function findRequestAnswerStep(requestId: string) {
  "use step";
  return findRequestAnswer(requestId);
}
