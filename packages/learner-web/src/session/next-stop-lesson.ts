import "server-only";
import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type LessonNotWritten } from "@zoonk/learn/_components/lesson-not-written-notice";
import { type NextStopLesson } from "@zoonk/learn/session/next-stop-screen";
import { type LessonStatus } from "@zoonk/learn/session/session-types";
import { type LessonRequest } from "../lib/lessons/use-lesson-writing";
import { SESSION_RUN_PARAM, SESSION_WRITING_PARAM } from "../lib/session/session-stop-param";

/** What the address asked for and the next lesson as it's saved; null for a stop that isn't a lesson. */
type AskedLesson = {
  limit: LessonLimit | null;
  request: LessonRequest;
  saved: { setAside: boolean; status: LessonStatus } | null;
};

/** How the start of the stop the address names was answered. */
export function readAskedLesson(
  search: Record<string, string | string[] | undefined>,
): LessonRequest {
  const generationId = search[SESSION_RUN_PARAM];

  if (typeof generationId === "string" && generationId.length > 0) {
    return { generationId, status: "writing" };
  }

  return search[SESSION_WRITING_PARAM] === "setAside" ? { status: "setAside" } : { status: "idle" };
}

/** A run the learner just started is waited for even while the saved lesson still says the last try failed. */
export function getNextStopLesson({ limit, request, saved }: AskedLesson): NextStopLesson {
  if (!saved || saved.status === "ready") {
    return "ready";
  }

  if (saved.status === "generating") {
    return "writing";
  }

  if (request.status === "writing") {
    return "notStarted";
  }

  if (saved.status === "failed" || request.status === "failed") {
    return "failed";
  }

  return request.status === "idle" && !limit ? "ready" : "notStarted";
}

/** A lesson's saved run may be long gone, so only readiness names it; this is the run the learner's tap started. */
export function getAskedRunId({
  request,
  saved,
}: Pick<AskedLesson, "request" | "saved">): string | null {
  return saved?.status !== "ready" && request.status === "writing" ? request.generationId : null;
}

/** Only a lesson nothing writes can be refused, so a stale `?limit=` never hides a wait. */
export function getNotWritten({
  lesson,
  limit,
  request,
  saved,
}: AskedLesson & { lesson: NextStopLesson }): LessonNotWritten | null {
  if (lesson !== "notStarted" && lesson !== "failed") {
    return null;
  }

  if (request.status === "setAside") {
    return request;
  }

  if (lesson === "failed" && saved?.setAside) {
    return { status: "setAside" };
  }

  return limit ? { limit, status: "refused" } : null;
}
