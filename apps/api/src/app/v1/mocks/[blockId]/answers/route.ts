import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { mockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { mockAnswerInputSchema } from "@zoonk/core/exams/mocks/mock-answer-contract";
import { saveMockAnswer } from "@zoonk/core/exams/mocks/save-mock-answer";
import { type NextRequest } from "next/server";

async function putAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/mocks/[blockId]/answers">,
) {
  const path = await readPathParams(context, mockPathParamsSchema);

  const body = await readBody(request, mockAnswerInputSchema);

  const result = await saveMockAnswer({ blockId: path.blockId, input: body });

  if (result.status !== "saved") {
    return examError({ status: result.status });
  }

  return new Response(null, { status: 204 });
}

export const PUT = withApiErrorBoundary("/v1/mocks/[blockId]/answers", putAnswer);
