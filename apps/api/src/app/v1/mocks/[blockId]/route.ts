import { serializeActivityResult } from "@/lib/activity-response";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { withApiImageUrls } from "@/lib/file-urls";
import { mockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getMock } from "@zoonk/core/exams/mocks/get-mock";
import { NextResponse } from "next/server";

async function getMockRoute(_request: Request, context: RouteContext<"/v1/mocks/[blockId]">) {
  const path = await readPathParams(context, mockPathParamsSchema);

  const result = await getMock(path.blockId);

  if (result.status !== "ready") {
    return examError(result);
  }

  return NextResponse.json(withApiImageUrls(serializeActivityResult(result.mock)));
}

export const GET = withApiErrorBoundary(getMockRoute);
