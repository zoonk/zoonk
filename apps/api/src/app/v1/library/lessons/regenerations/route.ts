import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { lessonRegenerationRequestSchema } from "@/lib/openapi/schemas/lesson-regenerations";
import { readBody } from "@/lib/request-input";
import { staffWriteHoldResponse } from "@/lib/staff-approval";
import { startOnce } from "@/workflows/_shared/run-token";
import { getLessonContentHookToken } from "@/workflows/lessons/lesson-content-result";
import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { pullLessonsForRegeneration } from "@zoonk/core/library/lessons/regenerate-lessons";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { type NextRequest, NextResponse } from "next/server";

function refusedRegeneration(status: "forbidden" | "invalid" | "unauthorized") {
  if (status === "unauthorized") {
    return errors.unauthorized();
  }

  if (status === "forbidden") {
    return errors.forbidden();
  }

  return errors.badRequest("Send a model, a prompt version or both");
}

async function createLessonRegeneration(request: NextRequest) {
  const parsed = await readBody(request, lessonRegenerationRequestSchema);

  const result = await pullLessonsForRegeneration(parsed);

  if (isStaffWriteHold(result)) {
    return staffWriteHoldResponse(result);
  }

  if (result.status !== "pulled") {
    return refusedRegeneration(result.status);
  }

  await Promise.all(
    result.lessonIds.map((lessonId) =>
      startOnce(lessonContentWorkflow, [{ lessonId }], getLessonContentHookToken(lessonId)),
    ),
  );

  return NextResponse.json({ lessonIds: result.lessonIds }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary(
  "/v1/library/lessons/regenerations",
  createLessonRegeneration,
);
