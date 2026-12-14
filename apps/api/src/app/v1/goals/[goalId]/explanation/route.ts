import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toAppSteps } from "@/lib/app-steps";
import { withApiImageUrls } from "@/lib/file-urls";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getExplanation } from "@zoonk/core/view-models/explain/get-explanation";
import { wordTutorSuggestions } from "@zoonk/player/questions/tutor-suggestion-words";
import { NextResponse } from "next/server";

async function getGoalExplanation(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/explanation">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getExplanation({ goalId: path.goalId });

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status !== "ready") {
    return errors.notFound();
  }

  const { lesson } = result.explanation;

  if (!lesson) {
    return NextResponse.json(withApiImageUrls(result.explanation));
  }

  const [steps, tutorSuggestions] = await Promise.all([
    toAppSteps(lesson.steps),
    wordTutorSuggestions(lesson.language),
  ]);

  return NextResponse.json(
    withApiImageUrls({ ...result.explanation, lesson: { ...lesson, steps, tutorSuggestions } }),
  );
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/explanation", getGoalExplanation);
