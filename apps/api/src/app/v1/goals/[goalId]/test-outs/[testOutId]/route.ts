import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalTestOutPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getTestOut } from "@zoonk/core/learner/test-out/get-test-out";
import { NextResponse } from "next/server";

async function getTestOutRoute(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/test-outs/[testOutId]">,
) {
  const path = await readPathParams(context, goalTestOutPathParamsSchema);
  const result = await getTestOut(path);

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls({ ...result.testOut, generationId: null }), {
        headers: { "Cache-Control": "no-store" },
      })
    : learnerAccessError(result.status);
}

export const GET = withApiErrorBoundary(
  "/v1/goals/[goalId]/test-outs/[testOutId]",
  getTestOutRoute,
);
