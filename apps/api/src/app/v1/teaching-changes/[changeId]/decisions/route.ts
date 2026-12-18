import { accessError, errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { teachingChangePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { decideTeachingChange } from "@zoonk/core/lesson-questions/decide-teaching-change";
import { teachingChangeDecisionInputSchema } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type NextRequest, NextResponse } from "next/server";

async function decide(
  request: NextRequest,
  context: RouteContext<"/v1/teaching-changes/[changeId]/decisions">,
) {
  const [decision, path] = await Promise.all([
    readBody(request, teachingChangeDecisionInputSchema),
    readPathParams(context, teachingChangePathParamsSchema),
  ]);

  const result = await decideTeachingChange({ changeId: path.changeId, decision });

  if (result.status === "drawing") {
    return errors.conflict("The screen is still being drawn");
  }

  if (result.status === "conflict") {
    return errors.conflict("The plan has changed since this was applied");
  }

  if (result.status !== "updated") {
    return accessError(result.status);
  }

  const { change, figure, planChange } = result;
  return NextResponse.json({ change, figure, planChange });
}

export const POST = withApiErrorBoundary("/v1/teaching-changes/[changeId]/decisions", decide);
