import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { prepareGoals } from "@/lib/goal-content";
import { toGoalStart } from "@/lib/goal-start";
import { coursePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { coursePathStartInputSchema } from "@zoonk/core/goals/course-start-contract";
import { startCoursePath } from "@zoonk/core/goals/start-course-goal";
import { type NextRequest, NextResponse } from "next/server";

async function startFromCourse(
  request: NextRequest,
  context: RouteContext<"/v1/courses/[courseId]/goals">,
) {
  const [body, path] = await Promise.all([
    readBody(request, coursePathStartInputSchema),
    readPathParams(context, coursePathParamsSchema),
  ]);

  const result = await startCoursePath({ courseId: path.courseId, input: body });

  switch (result.status) {
    case "created":
      await prepareGoals([result.goal]);
      return NextResponse.json(toGoalStart(result), { status: httpStatus.created });
    case "existing":
      await prepareGoals([result.goal]);
      return NextResponse.json(toGoalStart(result));
    case "refused":
      return result.refusals[0] ? goalRefusedError(result.refusals[0].decision) : errors.internal();
    case "notExam":
      return errors.unprocessableEntity("Only exam goals have an exam date");
    case "unauthorized":
      return errors.unauthorized();
    case "notFound":
      return errors.notFound();
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/courses/[courseId]/goals", startFromCourse);
