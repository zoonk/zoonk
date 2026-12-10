import { withApiErrorBoundary } from "@/lib/api-handler";
import { coursePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { estimateCoursePath } from "@zoonk/core/catalog/course-estimate";
import { NextResponse } from "next/server";

async function estimateCourse(
  _request: Request,
  context: { params: Promise<{ courseId: string }> },
) {
  const path = await readPathParams(context, coursePathParamsSchema);
  const estimate = await estimateCoursePath(path.courseId);

  return NextResponse.json(estimate?.lessons ? estimate : null);
}

export const GET = withApiErrorBoundary("/v1/courses/[courseId]/estimate", estimateCourse);
