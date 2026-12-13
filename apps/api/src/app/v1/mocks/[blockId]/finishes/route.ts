import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { mockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { finishMock } from "@zoonk/core/exams/mocks/finish-mock";
import { mockTimeZoneInputSchema } from "@zoonk/core/exams/mocks/mock-contract";
import { type NextRequest, NextResponse } from "next/server";

async function postFinish(
  request: NextRequest,
  context: RouteContext<"/v1/mocks/[blockId]/finishes">,
) {
  const path = await readPathParams(context, mockPathParamsSchema);

  const body = await readBody(request, mockTimeZoneInputSchema);

  const result = await finishMock({ blockId: path.blockId, input: body });

  if (result.status !== "finished" && result.status !== "expired") {
    return examError(result);
  }

  return NextResponse.json({ status: result.status });
}

export const POST = withApiErrorBoundary("/v1/mocks/[blockId]/finishes", postFinish);
