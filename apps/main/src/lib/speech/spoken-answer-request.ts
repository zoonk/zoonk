"use client";

import { postFromBrowser } from "@/lib/api/browser-api";
import { readRefusedLimit } from "@/lib/api/refused-limit";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { type SpokenAnswerOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";

async function readBody(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

async function toSpokenAnswerOutcome(response: Response): Promise<SpokenAnswerOutcome> {
  const body = await readBody(response);

  if (response.ok) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The API validates successful responses with spokenAnswerGradeSchema.
    const grade = body as SpokenAnswerGrade | null;
    return grade ? { grade, status: "graded" } : { status: "failed" };
  }

  const code = isJsonObject(body) ? getString(body.error, "code") : null;

  if (code === LESSON_PLAYER_ERROR_CODES.noSpeech) {
    return { status: "noSpeech" };
  }

  if (code === LESSON_PLAYER_ERROR_CODES.missedStart) {
    return { status: "missedStart" };
  }

  return readRefusedLimit({ body, status: response.status }) ?? { status: "failed" };
}

/** From the browser: transcribing takes a second or more, which would hold up the lesson's Server Actions. */
export async function requestSpokenGrade({
  attemptId,
  audio,
  durationMs,
  micStartupMs,
  stepId,
  studySessionId,
  practice,
  sayItBlockId,
}: {
  attemptId: string;
  audio: Blob;
  durationMs: number;
  micStartupMs?: number;
  stepId: string;
  studySessionId: string | null;
  practice?: {
    mistakeId: string;
    blockId?: string;
    goalId?: string;
    mockId?: string;
    answerIds: string[];
    practiceDurationMs: number;
  };
  /** A practice or review block whose say-it this recording answers, with `studySessionId`. */
  sayItBlockId?: string;
}): Promise<SpokenAnswerOutcome> {
  const form = new FormData();
  form.set("attemptId", attemptId);
  form.set("audio", audio);
  form.set("durationMs", String(Math.round(durationMs)));
  form.set("timeZone", getLocalTimeZone());

  if (micStartupMs !== undefined) {
    form.set("micStartupMs", String(Math.round(micStartupMs)));
  }

  if (practice) {
    form.set("mistakeId", practice.mistakeId);
    form.set("practiceDurationMs", String(Math.round(practice.practiceDurationMs)));
    form.set("answerIds", JSON.stringify(practice.answerIds));

    for (const name of ["blockId", "goalId", "mockId"] as const) {
      const value = practice[name];

      if (value) {
        form.set(name, value);
      }
    }
  }

  if (studySessionId) {
    form.set("studySessionId", studySessionId);
  }

  if (sayItBlockId) {
    form.set("blockId", sayItBlockId);
  }

  const response = await postFromBrowser({
    body: form,
    path: `/v1/steps/${encodeURIComponent(stepId)}/spoken-answers`,
  });

  return response ? toSpokenAnswerOutcome(response) : { status: "failed" };
}
