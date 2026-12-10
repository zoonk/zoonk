import { accessError, errors, quietServerError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { lessonPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { stopStalledRun } from "@/workflows/_shared/run-activity";
import { getLessonContentHookToken } from "@/workflows/lessons/lesson-content-result";
import { readLiveLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { NextResponse } from "next/server";
import { getHookByToken } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";

/** Reported here, so the 503 that follows says why. */
function unknownWriter(error: unknown) {
  reportFailure("Reading a workflow run failed", { error });
  return { status: "unknown" } as const;
}

async function observeRun(runId: string) {
  const { data: state, error } = await safeAsync(() => stopStalledRun(runId));

  if (error) {
    return unknownWriter(error);
  }

  return state.activity === "alive"
    ? { runId, status: state.activity }
    : { status: state.activity };
}

async function observeWriter({ lessonId, runId }: { lessonId: string; runId: string | null }) {
  if (runId) {
    return observeRun(runId);
  }

  const { data: hook, error } = await safeAsync(() =>
    getHookByToken(getLessonContentHookToken(lessonId)),
  );

  if (HookNotFoundError.is(error)) {
    return { status: "ended" } as const;
  }

  if (error) {
    return unknownWriter(error);
  }

  return observeRun(hook.runId);
}

async function getLessonReadiness(
  _request: Request,
  context: RouteContext<"/v1/library/lessons/[lessonId]/readiness">,
) {
  const path = await readPathParams(context, lessonPathParamsSchema);
  const result = await readLiveLessonWaitingState({ lessonId: path.lessonId, observeWriter });

  if (result.status === "unknown") {
    return quietServerError(errors.serviceUnavailable());
  }

  if (result.status === "ended") {
    return errors.serviceUnavailable();
  }

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  return NextResponse.json(result.state, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiErrorBoundary(
  "/v1/library/lessons/[lessonId]/readiness",
  getLessonReadiness,
);
