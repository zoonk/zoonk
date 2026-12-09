import { accessError, errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readDraftResponse } from "@/lib/goal-understanding";
import { goalUnderstandingPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { getPathOnboardingDraft } from "@zoonk/core/view-models/onboarding/get-onboarding-draft";
import { pathOnboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { revisePathOnboardingDraft } from "@zoonk/core/view-models/onboarding/revise-onboarding-draft";
import { type NextRequest, NextResponse } from "next/server";

type Context = RouteContext<"/v1/goal-understandings/[understandingId]">;

async function getGoalUnderstanding(_request: NextRequest, context: Context) {
  const path = await readPathParams(context, goalUnderstandingPathParamsSchema);

  const result = await getPathOnboardingDraft({ draftId: path.understandingId });

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  return NextResponse.json(await readDraftResponse(result.draft));
}

async function reviseGoalUnderstanding(request: NextRequest, context: Context) {
  const [path, body] = await Promise.all([
    readPathParams(context, goalUnderstandingPathParamsSchema),
    readBody(request, pathOnboardingDraftEditSchema),
  ]);

  const result = await revisePathOnboardingDraft({ draftId: path.understandingId, edit: body });

  if (result.status === "conflict") {
    return errors.conflict("This goal can't be changed now");
  }

  if (result.status === "invalid") {
    return errors.unprocessableEntity("This change doesn't apply to that goal");
  }

  if (result.status !== "revised") {
    return accessError(result.status);
  }

  return NextResponse.json(await readDraftResponse(result.draft));
}

export const GET = withApiErrorBoundary(getGoalUnderstanding);
export const PATCH = withApiErrorBoundary(reviseGoalUnderstanding);
