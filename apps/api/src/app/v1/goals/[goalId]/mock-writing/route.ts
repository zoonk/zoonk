import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { isRunActive } from "@/workflows/_shared/run-activity";
import { getMockPaperToken } from "@/workflows/goals/mock-paper-progress";
import { getMockPaperWriting } from "@zoonk/core/exams/mocks/mock-paper-writing";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type NextRequest, NextResponse } from "next/server";
import { getHookByToken } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";

/**
 * A lookup that failed answers as if no run were writing, so the screen keeps polling instead of
 * showing a failure; the next poll looks again.
 */
async function findPaperWriter(token: string): Promise<string | null> {
  const { data: hook, error } = await safeAsync(() => getHookByToken(token));

  if (HookNotFoundError.is(error)) {
    return null;
  }

  if (error) {
    reportFailure("Looking up a mock paper's writer failed", { error });
    return null;
  }

  return (await isRunActive(hook.runId)) ? hook.runId : null;
}

async function readMockWriting(
  _request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/mock-writing">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getMockPaperWriting({ goalId: path.goalId });

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  const { goalId, owed, paper } = result;
  const namespace = paper ? getMockPaperToken({ goalId, paper }) : null;
  const writer = namespace ? await findPaperWriter(namespace) : null;

  if (writer) {
    return NextResponse.json({ generationId: writer, namespace, status: "writing" });
  }

  return NextResponse.json({
    generationId: null,
    namespace: null,
    status: owed ? "starting" : "none",
  });
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/mock-writing", readMockWriting);
