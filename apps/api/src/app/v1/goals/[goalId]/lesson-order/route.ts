import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { setLessonOrder } from "@zoonk/core/profile/lens/set-lesson-order";
import { lessonOrderInputSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { type NextRequest, NextResponse } from "next/server";

async function putOrder(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/lesson-order">,
) {
  const [body, path] = await Promise.all([
    readBody(request, lessonOrderInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await setLessonOrder({ goalId: path.goalId, order: body.order });

  if (result.status !== "saved") {
    return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return NextResponse.json({ order: result.order });
}

export const PUT = withApiErrorBoundary("/v1/goals/[goalId]/lesson-order", putOrder);
