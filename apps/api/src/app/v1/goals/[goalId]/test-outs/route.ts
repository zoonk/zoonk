import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  getTestOutQuestionsToken,
  testOutQuestionsWorkflow,
} from "@/workflows/goals/test-out-questions-workflow";
import { getTestOut } from "@zoonk/core/learner/test-out/get-test-out";
import { startTestOut } from "@zoonk/core/learner/test-out/start-test-out";
import { testOutScopeSchema } from "@zoonk/core/learner/test-out/test-out-contract";
import { NextResponse } from "next/server";

async function startTestOutRoute(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/test-outs">,
) {
  const [{ goalId }, scope] = await Promise.all([
    readPathParams(context, goalPathParamsSchema),
    readBody(request, testOutScopeSchema),
  ]);

  const started = await startTestOut({ goalId, scope });

  if (started.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (started.status === "notFound") {
    return errors.notFound();
  }

  if (started.status === "refused") {
    return usageDecisionError(started.decision);
  }

  if (started.status === "nothingToSkip") {
    return NextResponse.json(started);
  }

  const { testOutId } = started;

  const generationId =
    started.status === "write"
      ? await startOnce(
          testOutQuestionsWorkflow,
          [{ analytics: started.analytics, goalId, testOutId, ...started.write }],
          getTestOutQuestionsToken({ testOutId }),
        )
      : null;

  const read = await getTestOut({ goalId, testOutId });

  if (read.status !== "ready") {
    return errors.notFound();
  }

  return NextResponse.json(withApiImageUrls({ ...read.testOut, generationId }), {
    ...(generationId && {
      headers: { Location: `/v1/generations/${encodeURIComponent(generationId)}` },
      status: httpStatus.accepted,
    }),
  });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/test-outs", startTestOutRoute);
