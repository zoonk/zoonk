import { accessError, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { lessonVisitPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readBody, readPathParams } from "@/lib/request-input";
import { lessonVisitInputSchema } from "@zoonk/core/brands/lessons/contract";
import { countLessonVisit } from "@zoonk/core/brands/lessons/count-lesson-visit";

async function createVisit(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/lessons/[lessonId]/visits">,
) {
  const [input, path] = await Promise.all([
    readBody(request, lessonVisitInputSchema),
    readPathParams(context, lessonVisitPathParamsSchema),
  ]);

  const { status } = await countLessonVisit({ ...path, input });

  return status === "counted"
    ? new Response(null, { status: httpStatus.noContent })
    : accessError(status);
}

export const POST = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/lessons/[lessonId]/visits",
  createVisit,
);
