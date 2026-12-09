import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { serializePathSyllabus } from "@/lib/syllabus-path-response";
import {
  getPathSyllabusView,
  getSyllabusView,
} from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { NextResponse } from "next/server";

async function getSyllabus(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/syllabus">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const [result, previous] = await Promise.all([
    getPathSyllabusView({ goalId: path.goalId }),
    getSyllabusView({ goalId: path.goalId }),
  ]);

  if (result.status !== "ready") {
    return learnerAccessError(result.status === "unauthorized" ? "unauthorized" : "notFound");
  }

  return NextResponse.json(
    withApiImageUrls(
      serializePathSyllabus(
        result.syllabus,
        previous.status === "ready" ? previous.syllabus : undefined,
      ),
    ),
  );
}

export const GET = withApiErrorBoundary(getSyllabus);
