import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { withApiImageUrls } from "@/lib/file-urls";
import { mockSectionPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { mockTimeZoneInputSchema } from "@zoonk/core/exams/mocks/mock-contract";
import { submitMockSection } from "@zoonk/core/exams/mocks/submit-mock-section";
import { type NextRequest, NextResponse } from "next/server";

async function postSubmission(
  request: NextRequest,
  context: RouteContext<"/v1/mocks/[blockId]/sections/[section]/submissions">,
) {
  const path = await readPathParams(context, mockSectionPathParamsSchema);

  const body = await readBody(request, mockTimeZoneInputSchema);

  const result = await submitMockSection({
    blockId: path.blockId,
    input: body,
    section: path.section,
  });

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

export const POST = withApiErrorBoundary(
  "/v1/mocks/[blockId]/sections/[section]/submissions",
  postSubmission,
);
