import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { NextResponse } from "next/server";

async function getSyllabus(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/syllabus">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getPathSyllabusView({ goalId: path.goalId });

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls(result.syllabus))
    : learnerAccessError(result.status === "unauthorized" ? "unauthorized" : "notFound");
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/syllabus", getSyllabus);
