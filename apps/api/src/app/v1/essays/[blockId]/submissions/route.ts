import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { essayPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { essaySubmissionInputSchema } from "@zoonk/core/exams/essays/essay-contract";
import { submitEssay } from "@zoonk/core/exams/essays/submit-essay";
import { type NextRequest, NextResponse } from "next/server";

async function postEssaySubmission(
  request: NextRequest,
  context: RouteContext<"/v1/essays/[blockId]/submissions">,
) {
  const path = await readPathParams(context, essayPathParamsSchema);

  const body = await readBody(request, essaySubmissionInputSchema);

  const result = await submitEssay({ blockId: path.blockId, input: body });

  if (result.status !== "writingGraded") {
    return examError({ status: result.status });
  }

  return NextResponse.json(result.draft.grade);
}

export const POST = withApiErrorBoundary("/v1/essays/[blockId]/submissions", postEssaySubmission);
