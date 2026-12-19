import { withApiErrorBoundary } from "@/lib/api-handler";
import { spokenAnswerRefusalError } from "@/lib/language-errors";
import { pronunciationReviewPathParamsSchema } from "@/lib/openapi/schemas/pronunciation";
import { readAudioForm, readPathParams } from "@/lib/request-input";
import { answerPronunciationReview } from "@zoonk/core/language/pronunciation/answer-pronunciation-review";
import { pronunciationAnswerFieldsSchema } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createPronunciationAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/pronunciation-reviews/[reviewId]/answers">,
) {
  const [form, path] = await Promise.all([
    readAudioForm(request, pronunciationAnswerFieldsSchema),
    readPathParams(context, pronunciationReviewPathParamsSchema),
  ]);

  const result = await answerPronunciationReview({
    audio: form.audio,
    fields: form.fields,
    reviewId: path.reviewId,
  });

  if (result.status !== "graded") {
    return spokenAnswerRefusalError(result, {
      noSpeech: "We couldn't hear the whole sentence. Try again.",
      notFound: "Pronunciation review not found",
    });
  }

  return NextResponse.json(result.grade);
}

export const POST = withApiErrorBoundary(
  "/v1/pronunciation-reviews/[reviewId]/answers",
  createPronunciationAnswer,
);
