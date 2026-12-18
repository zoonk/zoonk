import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { withApiImageUrls } from "@/lib/file-urls";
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

  if (!("mock" in result)) {
    return examError(result);
  }

  if (result.status === "notRunning") {
    return examError({ status: "notRunning" });
  }

  if (!result.mock) {
    return examError({ status: "notFound" });
  }

  return NextResponse.json({
    mock: withApiImageUrls(result.mock),
    onboardingMissions: result.onboardingMissions,
    status: result.status,
  });
}

export const POST = withApiErrorBoundary("/v1/mocks/[blockId]/finishes", postFinish);
