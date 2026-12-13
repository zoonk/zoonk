import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { readBody } from "@/lib/request-input";
import { answerMaterialQuestion } from "@zoonk/core/library/sources/answer-material-question";
import { materialQuestionInputSchema } from "@zoonk/core/library/sources/material-question-contract";
import { type NextRequest, NextResponse } from "next/server";

async function askMaterialQuestion(request: NextRequest) {
  const parsed = await readBody(request, materialQuestionInputSchema);

  const result = await answerMaterialQuestion(parsed);

  if (result.status === "answered") {
    return NextResponse.json(result.answer);
  }

  if (result.status === "notFound") {
    return errors.notFound("Material not found");
  }

  if (result.status === "materialReading") {
    return createErrorResponse({
      code: "materialReading",
      message: "The material is still being read",
      status: httpStatus.conflict,
    });
  }

  return usageDecisionError(result);
}

export const POST = withApiErrorBoundary("/v1/material-questions", askMaterialQuestion);
