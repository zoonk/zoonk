"use client";

import { type LessonReadiness, type LessonStatus } from "@zoonk/learn/session/session-types";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getFromBrowser } from "../api/browser-api";

const STATUSES = new Set<string>([
  "failed",
  "generating",
  "notStarted",
  "ready",
] satisfies LessonStatus[]);

function isLessonStatus(value: string | null): value is LessonStatus {
  return value !== null && STATUSES.has(value);
}

/** A session that ended, or a lesson that's gone: answers too, since waiting changes neither. */
const REFUSALS = new Set<number>([httpStatus.unauthorized, httpStatus.notFound]);

/** Null when nothing answered, such as offline: whoever waits asks again. */
export async function readLessonReadiness(lessonId: string): Promise<LessonReadiness | null> {
  const response = await getFromBrowser(
    `/v1/library/lessons/${encodeURIComponent(lessonId)}/readiness`,
  );

  if (response && REFUSALS.has(response.status)) {
    return { generationId: null, setAside: false, status: "notStarted" };
  }

  if (!response?.ok) {
    return null;
  }

  const body: unknown = await response.json().catch(() => null);
  const status = getString(body, "status");

  return isLessonStatus(status)
    ? {
        generationId: getString(body, "generationId"),
        setAside: isJsonObject(body) && body.setAside === true,
        status,
      }
    : null;
}
