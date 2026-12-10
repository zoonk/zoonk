import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { resumeGoalWork, startGoalWork } from "@/lib/goal-content";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { continueGoalAtNextLevel } from "@zoonk/core/goals/continue-goal-at-next-level";
import { NextResponse } from "next/server";

type Refusal = Exclude<
  Awaited<ReturnType<typeof continueGoalAtNextLevel>>,
  { status: "created" | "existing" }
>;

function refuse({ status }: Refusal) {
  if (status === "unauthorized") {
    return errors.unauthorized();
  }

  if (status === "notFound") {
    return errors.notFound();
  }

  return status === "notFinished"
    ? errors.conflict("Finish the plan's lessons first")
    : errors.unprocessableEntity("This goal has no next level to continue at");
}

async function postNextLevel(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/next-level">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await continueGoalAtNextLevel(path.goalId);

  if (!("goal" in result)) {
    return refuse(result);
  }

  const goal = { ...result.goal, examDate: null };
  const isNew = result.status === "created";

  const { generations, research } = await (isNew
    ? startGoalWork([result.goal])
    : resumeGoalWork(result.goal));

  return NextResponse.json(
    { generations, goal, research },
    { status: isNew ? httpStatus.created : httpStatus.ok },
  );
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/next-level", postNextLevel);
