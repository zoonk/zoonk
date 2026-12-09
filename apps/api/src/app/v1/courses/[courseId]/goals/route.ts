import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startGoalGeneration, startGoalWork } from "@/lib/goal-content";
import { readGoalResponse } from "@/lib/goal-response";
import { coursePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { courseGoalStartInputSchema } from "@zoonk/core/goals/course-start-contract";
import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { isResearchedCourseStart } from "@zoonk/core/goals/goal-research";
import { startCoursePath } from "@zoonk/core/goals/start-course-goal";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

async function startCourseGoalGeneration(goal: GoalPathView) {
  const { error } = await safeAsync(async () => {
    await (isResearchedCourseStart(goal) ? startGoalWork([goal]) : startGoalGeneration({ goal }));
  });

  if (error) {
    logError("[courseGoals] The goal's run didn't start:", error);
  }
}

async function startFromCourse(
  request: NextRequest,
  context: RouteContext<"/v1/courses/[courseId]/goals">,
) {
  const [body, path] = await Promise.all([
    readBody(request, courseGoalStartInputSchema),
    readPathParams(context, coursePathParamsSchema),
  ]);

  const { dailyMinutes: _day, studyDays: _days, studyTime: _time, targetDate, ...input } = body;

  const result = await startCoursePath({
    courseId: path.courseId,
    input: { ...input, targetDate: targetDate ?? undefined },
  });

  switch (result.status) {
    case "created":
      await startCourseGoalGeneration(result.goal);
      return NextResponse.json(await readGoalResponse(result.goal), { status: CREATED });
    case "existing":
      return NextResponse.json(await readGoalResponse(result.goal));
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

export const POST = withApiErrorBoundary(startFromCourse);
