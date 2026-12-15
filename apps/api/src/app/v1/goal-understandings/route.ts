import { accessError, createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import {
  getUnderstandingLocation,
  runSavedDraft,
  startUnderstandingRun,
} from "@/lib/goal-understanding";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { readBody } from "@/lib/request-input";
import { isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { goalUnderstandingInputSchema } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { startPathGoalUnderstanding } from "@zoonk/core/view-models/onboarding/start-goal-understanding";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

/** A draft no run has recorded was paid for by its start; one whose run already ran is read again as a retry. */
async function runDraft(draft: Parameters<typeof runSavedDraft>[0]) {
  if (draft.generationId === null) {
    return { draft: await startUnderstandingRun(draft), status: "reading" as const };
  }

  return runSavedDraft(draft);
}

async function createGoalUnderstanding(request: NextRequest) {
  const parsed = await readBody(request, goalUnderstandingInputSchema);

  const result = await startPathGoalUnderstanding(parsed);

  if (result.status === "unauthorized" || isRefusedUsage(result)) {
    return usageDecisionError(result);
  }

  if (result.status === "conflict") {
    return errors.conflict("The setup changed");
  }

  if (result.status === "materialUnavailable") {
    return createErrorResponse({
      code: "MATERIAL_UNAVAILABLE",
      details: { sourceIds: result.sourceIds },
      message: "Material in sourceIds names none of the learner's uploads",
      status: httpStatus.unprocessableEntity,
    });
  }

  const headers = { Location: getUnderstandingLocation(result.draft.id) };

  if (result.status === "understood") {
    return NextResponse.json(result.draft, { headers, status: CREATED });
  }

  const run = await runDraft(result.draft);

  if (isRefusedUsage(run)) {
    return usageDecisionError(run);
  }

  if (run.status === "reading") {
    return NextResponse.json(run.draft, { headers, status: httpStatus.accepted });
  }

  if (run.status === "understood") {
    return NextResponse.json(run.draft, { headers, status: CREATED });
  }

  return accessError(run.status);
}

export const POST = withApiErrorBoundary("/v1/goal-understandings", createGoalUnderstanding);
