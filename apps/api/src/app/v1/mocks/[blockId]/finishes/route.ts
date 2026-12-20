import { withApiErrorBoundary } from "@/lib/api-handler";
import { mockOutcomeResponse } from "@/lib/exam-errors";
import { mockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { finishMock } from "@zoonk/core/exams/mocks/finish-mock";
import { mockTimeZoneInputSchema } from "@zoonk/core/exams/mocks/mock-contract";
import { type NextRequest } from "next/server";

async function postFinish(
  request: NextRequest,
  context: RouteContext<"/v1/mocks/[blockId]/finishes">,
) {
  const path = await readPathParams(context, mockPathParamsSchema);
  const body = await readBody(request, mockTimeZoneInputSchema);

  return mockOutcomeResponse(await finishMock({ blockId: path.blockId, input: body }));
}

export const POST = withApiErrorBoundary("/v1/mocks/[blockId]/finishes", postFinish);
