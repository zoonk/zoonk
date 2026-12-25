"use client";

import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { timedSlowDown } from "@zoonk/learn/_components/slow-down-end";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";
import { ensureGuestSession } from "../guest/ensure-guest-session";

export type LessonWritingAnswer =
  | { generationId: string; status: "writing" }
  | { limit: LessonLimit; status: "refused" }
  | { status: "failed" }
  | { status: "ready" }
  | { status: "setAside" };

function readAnswer({
  body,
  response,
}: {
  body: unknown;
  response: Response;
}): LessonWritingAnswer {
  const code = isJsonObject(body) ? getString(body.error, "code") : null;

  const limit = readRefusedLimit({ body, status: response.status });

  if (limit) {
    return { limit: timedSlowDown(limit), status: "refused" };
  }

  if (
    response.status === httpStatus.conflict &&
    code === LESSON_PLAYER_ERROR_CODES.lessonSetAside
  ) {
    return { status: "setAside" };
  }

  if (!response.ok) {
    return { status: "failed" };
  }

  if (getString(body, "status") === "ready") {
    return { status: "ready" };
  }

  const generationId = getString(body, "generationId");
  return generationId ? { generationId, status: "writing" } : { status: "failed" };
}

export async function askToWriteLesson(lessonId: string): Promise<LessonWritingAnswer> {
  const guest = await ensureGuestSession();

  if (guest.status !== "ready") {
    return { status: "failed" };
  }

  const response = await postFromBrowser({
    path: `/v1/library/lessons/${encodeURIComponent(lessonId)}/generations`,
  });

  if (!response) {
    return { status: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);
  return readAnswer({ body, response });
}
