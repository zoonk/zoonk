import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { lessonRedraftRequestSchema } from "@/lib/openapi/schemas/lesson-regenerations";
import { lessonPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { staffWriteHoldResponse } from "@/lib/staff-approval";
import { startOnce } from "@/workflows/_shared/run-token";
import { getLessonContentHookToken } from "@/workflows/lessons/lesson-content-result";
import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { approveSetAsideRedraft } from "@zoonk/core/library/lessons/redraft-set-aside-lesson";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { NextResponse } from "next/server";

async function createLessonRedraft(
  request: Request,
  context: RouteContext<"/v1/library/lessons/[lessonId]/redrafts">,
) {
  const { lessonId } = await readPathParams(context, lessonPathParamsSchema);
  const { approval } = await readBody(request, lessonRedraftRequestSchema, { emptyBody: {} });

  const result = await approveSetAsideRedraft({ approval, lessonId });

  if (isStaffWriteHold(result)) {
    return staffWriteHoldResponse(result);
  }

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "forbidden") {
    return errors.forbidden();
  }

  if (result.status === "notFound") {
    return errors.notFound("No set-aside shared lesson has this id");
  }

  await startOnce(
    lessonContentWorkflow,
    [{ lessonId, releaseSetAside: true }],
    getLessonContentHookToken(lessonId),
  );

  return NextResponse.json({ lessonId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary(
  "/v1/library/lessons/[lessonId]/redrafts",
  createLessonRedraft,
);
