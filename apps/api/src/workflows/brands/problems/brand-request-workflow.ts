import { type RequestReading, toProblemRequest } from "@zoonk/core/brands/problems/problem-request";
import { type RequestDraft } from "@zoonk/core/brands/problems/understand-request";
import { GOAL_UNDERSTANDING_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata } from "workflow";
import { resolveIdentity } from "../../_shared/library-identity";
import { repeatUntil } from "../../_shared/repeat-until";
import { waitForRun } from "../../_shared/run-token";
import { waitForMaterialReading } from "../../research/wait-for-material-reading";
import { settleHoldStep } from "../steps/hold-steps";
import { startAnswer } from "./start-answer";
import {
  completeRequestStep,
  failRequestStep,
  findRequestAnswerStep,
  linkHelpingProductsStep,
  readLatestProblemStep,
  readRequestStep,
  recordRequestRunStep,
  requestProgressStep,
  saveProblemStep,
} from "./steps/request-steps";

/** Each time, another person's new problem landed during the search. */
const MAX_SEARCHES = 5;

type BrandRequestResult = { requestId: string; status: "missing" | "understood" };

/**
 * The company's problem this request is one more of, or a new one. Every search reads only the need
 * in general words.
 */
async function findProblem({
  draft,
  reading,
  workflowRunId,
}: {
  draft: RequestDraft;
  reading: RequestReading;
  workflowRunId: string;
}): Promise<string | null> {
  if (reading.problemId) {
    await linkHelpingProductsStep({ problemId: reading.problemId, reading });
    return reading.problemId;
  }

  const request = toProblemRequest({ draft, reading });

  if (!request) {
    return null;
  }

  const search = async () => {
    const latestId = await readLatestProblemStep(request);

    const resolution = await resolveIdentity({
      analytics: {
        contentScope: "shared",
        distinctId: draft.userId,
        ...(draft.brandHoldId && { holdId: draft.brandHoldId }),
        traceId: workflowRunId,
      },
      request,
      searchTerms: reading.need.searchTerms,
    });

    if (resolution.kind === "existing") {
      await linkHelpingProductsStep({ problemId: resolution.id, reading });
      return resolution.id;
    }

    const saved = await saveProblemStep({ latestId, reading, request });
    return saved.status === "saved" ? saved.problemId : null;
  };

  const problemId = await repeatUntil({
    done: (found) => found !== null,
    run: search,
    times: MAX_SEARCHES,
  });

  if (!problemId) {
    throw new Error("New problems kept landing while this one was being matched.");
  }

  return problemId;
}

async function understand({
  draft,
  workflowRunId,
}: {
  draft: RequestDraft;
  workflowRunId: string;
}): Promise<void> {
  if (draft.sourceIds.length > 0) {
    await waitForMaterialReading({ kind: "sources", sourceIds: draft.sourceIds });
  }

  const reading = await readRequestStep(draft.id, draft.brandHoldId);

  if (!reading) {
    throw new Error("The company this request is for is gone.");
  }

  const problemId = await findProblem({ draft, reading, workflowRunId });
  await completeRequestStep({ draftId: draft.id, problemId, reading, userId: draft.userId });
}

/**
 * A head start: the plan the person is about to build starts it again when this one didn't. Waits
 * for it to end, since it spends what was set aside for the request.
 */
async function answerAhead({ brandHoldId, id, userId }: RequestDraft): Promise<void> {
  const target = await findRequestAnswerStep(id);

  if (target) {
    const runId = await startAnswer({
      analytics: { distinctId: userId, ...(brandHoldId && { holdId: brandHoldId }) },
      target,
    });

    if (brandHoldId) {
      await waitForRun(runId, "1s");
    }
  }
}

async function answerRequest({
  draft,
  workflowRunId,
}: {
  draft: RequestDraft;
  workflowRunId: string;
}): Promise<void> {
  const { id: requestId, userId } = draft;

  try {
    if (draft.status !== "understood") {
      await understand({ draft, workflowRunId });
    }
  } catch (error) {
    await failRequestStep({ draftId: requestId, userId });

    await requestProgressStep(
      {
        entityId: requestId,
        reason: "aiGenerationFailed",
        status: "error",
        step: WORKFLOW_ERROR_STEP,
      },
      { last: true },
    );

    throw error;
  }

  await requestProgressStep(
    { entityId: requestId, status: "completed", step: GOAL_UNDERSTANDING_READY_STEP },
    { last: true },
  );

  await answerAhead(draft);
}

export async function brandRequestWorkflow({
  requestId,
}: {
  requestId: string;
}): Promise<BrandRequestResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const draft = await recordRequestRunStep({ draftId: requestId, runId: workflowRunId });

  if (!draft) {
    await requestProgressStep(
      { entityId: requestId, reason: "notFound", status: "error", step: WORKFLOW_ERROR_STEP },
      { last: true },
    );

    return { requestId, status: "missing" };
  }

  try {
    await answerRequest({ draft, workflowRunId });
  } finally {
    if (draft.brandHoldId) {
      await settleHoldStep(draft.brandHoldId);
    }
  }

  return { requestId, status: "understood" };
}
