import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import { getLessonContentHookToken } from "@/workflows/lessons/lesson-content-result";
import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { repairSetAsideLesson } from "@zoonk/core/staff/repair-set-aside-lesson";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const inputSchema = z.strictObject({ apply: z.boolean().default(false), lessonId: uuidSchema() });

async function repairSetAside(request: Request) {
  const input = await readBody(request, inputSchema);
  const result = await repairSetAsideLesson(input);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "missingScope" && input.apply) {
    return createErrorResponse({
      code: "REPAIR_SCOPE_REQUIRED",
      message: "Log in with pnpm zoonk login --repair to apply repairs.",
      status: httpStatus.forbidden,
    });
  }

  if (result.status === "missingScope" || result.status === "forbidden") {
    return errors.forbidden();
  }

  if (result.status === "notFound") {
    return errors.notFound("No set-aside shared lesson has this id");
  }

  if (result.status === "applied") {
    await startOnce(
      lessonContentWorkflow,
      [{ lessonId: input.lessonId }],
      getLessonContentHookToken(input.lessonId),
    );
  }

  return NextResponse.json(result);
}

export const POST = withApiErrorBoundary(repairSetAside);
