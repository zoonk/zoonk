import { withApiErrorBoundary } from "@/lib/api-handler";
import { mockOutcomeResponse } from "@/lib/exam-errors";
import { mockSectionPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { mockTimeZoneInputSchema } from "@zoonk/core/exams/mocks/mock-contract";
import { submitMockSection } from "@zoonk/core/exams/mocks/submit-mock-section";
import { type NextRequest } from "next/server";

async function postSubmission(
  request: NextRequest,
  context: RouteContext<"/v1/mocks/[blockId]/sections/[section]/submissions">,
) {
  const path = await readPathParams(context, mockSectionPathParamsSchema);
  const body = await readBody(request, mockTimeZoneInputSchema);

  return mockOutcomeResponse(
    await submitMockSection({ blockId: path.blockId, input: body, section: path.section }),
  );
}

export const POST = withApiErrorBoundary(
  "/v1/mocks/[blockId]/sections/[section]/submissions",
  postSubmission,
);
