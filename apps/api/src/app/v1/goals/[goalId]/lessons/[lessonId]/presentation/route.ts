import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { presentationPathSchema } from "@/lib/openapi/paths/lesson-presentation";
import { readBody, readPathParams } from "@/lib/request-input";
import { startPresentation } from "@/workflows/lessons/lesson-presentation-workflow";
import { presentationRequestSchema } from "@zoonk/core/library/presentations/contract";
import {
  getLessonPresentation,
  requestLessonPresentation,
} from "@zoonk/core/library/presentations/lesson-presentation";
import { NextResponse } from "next/server";
import { getRun } from "workflow/api";

const path = "/v1/goals/[goalId]/lessons/[lessonId]/presentation";
type Context = RouteContext<typeof path>;

async function read(_request: Request, context: Context) {
  const view = await getLessonPresentation(await readPathParams(context, presentationPathSchema));
  return view ? NextResponse.json(view) : errors.notFound();
}

async function change(request: Request, context: Context) {
  const [scope, body] = await Promise.all([
    readPathParams(context, presentationPathSchema),
    readBody(request, presentationRequestSchema),
  ]);

  const result = await requestLessonPresentation({ ...scope, request: body });

  if (!result) {
    return errors.notFound();
  }

  if (!result.target) {
    return NextResponse.json(result.view);
  }

  const runId = await startPresentation(result.target);
  await getRun(runId).returnValue;
  const view = await getLessonPresentation(scope);
  return view ? NextResponse.json(view) : errors.notFound();
}

export const GET = withApiErrorBoundary(path, read);
export const POST = withApiErrorBoundary(path, change);
