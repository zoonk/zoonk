import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { readQueryParams } from "@/lib/request-input";
import { readyLessonsQuerySchema } from "@zoonk/core/catalog/ready-lesson-contract";
import { listReadyLessons } from "@zoonk/core/catalog/ready-lessons";
import { NextResponse } from "next/server";

async function getReadyLessons(request: Request) {
  const result = await listReadyLessons(readQueryParams(request, readyLessonsQuerySchema));

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json({ lessons: result.lessons, nextCursor: result.nextCursor });
}

export const GET = withApiErrorBoundary("/v1/ready-lessons", getReadyLessons);
