import { withApiErrorBoundary } from "@/lib/api-handler";
import { spokenAnswerRefusalError } from "@/lib/language-errors";
import { stepPathParamsSchema } from "@/lib/openapi/schemas/steps";
import { readAudioForm, readPathParams } from "@/lib/request-input";
import { gradeSpokenAnswer } from "@zoonk/core/library/language/grade-spoken-answer";
import {
  spokenAnswerFieldsSchema,
  spokenAnswerGradeSchema,
} from "@zoonk/core/library/language/spoken-answer-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createSpokenAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/steps/[stepId]/spoken-answers">,
) {
  const [form, path] = await Promise.all([
    readAudioForm(request, spokenAnswerFieldsSchema),
    readPathParams(context, stepPathParamsSchema),
  ]);

  const result = await gradeSpokenAnswer({
    audio: form.audio,
    fields: form.fields,
    stepId: path.stepId,
  });

  if (result.status !== "graded") {
    return spokenAnswerRefusalError(result, {
      noSpeech: "We couldn't hear any words. Try again, or type your answer.",
      notFound: "Speaking screen not found",
    });
  }

  return NextResponse.json(spokenAnswerGradeSchema.parse(result.grade));
}

export const POST = withApiErrorBoundary("/v1/steps/[stepId]/spoken-answers", createSpokenAnswer);
