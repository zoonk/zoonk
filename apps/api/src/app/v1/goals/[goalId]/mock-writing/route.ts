import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mockWritingQuerySchema } from "@/lib/openapi/schemas/mocks";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { isRunActive } from "@/workflows/_shared/run-activity";
import { getMockPaperToken } from "@/workflows/goals/mock-paper-progress";
import { getMockPaperWriting } from "@zoonk/core/exams/mocks/mock-paper-writing";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type NextRequest, NextResponse } from "next/server";
import { getHookByToken } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";

/**
 * The run writing the paper, `null` when none is, or `undefined` when a lookup failed: the screen
 * then keeps polling as if one were starting, and the next poll looks again.
 */
async function findPaperWriter(token: string): Promise<string | null | undefined> {
  const { data: writer, error } = await safeAsync(async () => {
    const hook = await getHookByToken(token);
    return (await isRunActive(hook.runId)) ? hook.runId : null;
  });

  if (HookNotFoundError.is(error)) {
    return null;
  }

  if (error) {
    logWarning("Couldn't tell whether a mock paper is being written.", error);
    return undefined;
  }

  return writer;
}

async function readMockWriting(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/mock-writing">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const { source } = readQueryParams(request, mockWritingQuerySchema);
  const result = await getMockPaperWriting({ goalId: path.goalId, source });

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
    status: owed || writer === undefined ? "starting" : "none",
  });
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/mock-writing", readMockWriting);
