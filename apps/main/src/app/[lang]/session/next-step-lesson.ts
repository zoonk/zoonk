import "server-only";
import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type LessonNotWritten } from "@zoonk/learn/_components/lesson-not-written-notice";
import { type NextStopLesson } from "@zoonk/learn/session/next-stop";
import { type DayStep } from "@zoonk/learn/session/session-types";

/** A run the learner just started is waited for even while the saved lesson still says the last try failed. */
export function getNextStopLesson({
  limit,
  request,
  step,
}: {
  limit: LessonLimit | null;
  request: LessonRequest;
  step: DayStep;
}): NextStopLesson {
  if (step.kind !== "learn") {
    return "ready";
  }

  const status = step.lesson?.status;

  if (status === "ready") {
    return "ready";
  }

  if (status === "generating") {
    return "writing";
  }

  if (request.status === "writing") {
    return "notStarted";
  }

  if (status === "failed" || request.status === "failed") {
    return "failed";
  }

  return request.status === "idle" && !limit ? "ready" : "notStarted";
}

/** A lesson's saved run may be long gone, so only readiness names it; this is the run the learner's tap started. */
export function getAskedRunId({
  request,
  step,
}: {
  request: LessonRequest;
  step: DayStep;
}): string | null {
  return step.lesson?.status !== "ready" && request.status === "writing"
    ? request.generationId
    : null;
}

/** Only a lesson nothing writes can be refused, so a stale `?limit=` never hides a wait. */
export function getNotWritten({
  lesson,
  limit,
  request,
  step,
}: {
  lesson: NextStopLesson;
  limit: LessonLimit | null;
  request: LessonRequest;
  step: DayStep;
}): LessonNotWritten | null {
  if ((lesson === "notStarted" || lesson === "failed") && request.status === "setAside") {
    return request;
  }

  if (lesson === "failed" && step.lesson?.setAside) {
    return { status: "setAside" };
  }

  return lesson === "notStarted" && limit ? { limit, status: "refused" } : null;
}
