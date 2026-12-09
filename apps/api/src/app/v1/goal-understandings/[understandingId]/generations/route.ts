import { accessError, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readDraftResponse, runSavedDraft } from "@/lib/goal-understanding";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { goalUnderstandingPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { getPathOnboardingDraft } from "@zoonk/core/view-models/onboarding/get-onboarding-draft";
import { type NextRequest, NextResponse } from "next/server";

async function createGoalUnderstandingGeneration(
  _request: NextRequest,
  context: RouteContext<"/v1/goal-understandings/[understandingId]/generations">,
) {
  const path = await readPathParams(context, goalUnderstandingPathParamsSchema);
  const current = await getPathOnboardingDraft({ draftId: path.understandingId });

  if (current.status !== "ready") {
    return accessError(current.status);
  }

  const run = await runSavedDraft(current.draft);

  if (isRefusedUsage(run)) {
    return usageDecisionError(run);
  }

  if (run.status === "reading") {
    return NextResponse.json(await readDraftResponse(run.draft), { status: httpStatus.accepted });
  }

  if (run.status === "understood") {
    return NextResponse.json(await readDraftResponse(run.draft));
  }

  return accessError(run.status);
}

export const POST = withApiErrorBoundary(createGoalUnderstandingGeneration);
