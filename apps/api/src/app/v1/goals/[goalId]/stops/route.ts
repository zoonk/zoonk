import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { signUpRequiredError } from "@/lib/lesson-player-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams, readQueryParams } from "@/lib/request-input";
import { respondWithStopWriting } from "@/lib/stop-writing";
import { studySessionError } from "@/lib/study-session-errors";
import { openStop, startStop } from "@zoonk/core/stops/start-stop";
import { startStopBodySchema, startStopQuerySchema } from "@zoonk/core/stops/stop-action-contract";
import { type NextRequest, NextResponse } from "next/server";

async function startGoalStop(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/stops">,
) {
  const { view } = readQueryParams(request, startStopQuerySchema);

  const [body, { goalId }] = await Promise.all([
    readBody(request, startStopBodySchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const input = { ...body, goalId };
  const result = await (view === "opening" ? openStop(input) : startStop(input));

  switch (result.status) {
    case "started":
    case "opened":
    case "changed":
      return NextResponse.json(result);
    case "writingNeeded":
      return respondWithStopWriting(result.writing);
    case "needsChoice":
      return examError(result);
    case "signUpRequired":
      return signUpRequiredError();
    case "goalNotActive":
    case "lessonRefused":
    case "notFound":
    case "plusRequired":
    case "questionsNeeded":
    case "unauthorized":
      return studySessionError(result);
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/stops", startGoalStop);
