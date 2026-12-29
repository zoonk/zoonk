"use client";

import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { type SpokenAnswerOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

async function toSpokenAnswerOutcome(response: Response): Promise<SpokenAnswerOutcome> {
  const body: unknown = await response.json().catch(() => null);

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

type SpokenInput = {
  attemptId: string;
  audio: Blob;
  durationMs: number;
  micStartupMs?: number;
  runId?: string;
  stepId: string;
  studySessionId: string | null;
  usedHelp?: boolean;
  practice?: {
    mistakeId: string;
    blockId?: string;
    goalId?: string;
    mockId?: string;
    roundId: string;
    skillId?: string;
    answerIds: string[];
    practiceDurationMs: number;
  };
  /** The block one of whose questions this screen takes the place of. */
  blockId?: string;
};

type PracticeOutcome = SpokenAnswerOutcome | { status: "stale" };

export function requestSpokenGrade(
  input: SpokenInput & { practice?: never },
): Promise<SpokenAnswerOutcome>;
export function requestSpokenGrade(input: SpokenInput): Promise<PracticeOutcome>;
/** From the browser: transcribing takes a second or more, which would hold up the lesson's Server Actions. */
export async function requestSpokenGrade({
  attemptId,
  audio,
  durationMs,
  micStartupMs,
  runId,
  stepId,
  studySessionId,
  practice,
  blockId,
  usedHelp,
}: SpokenInput): Promise<PracticeOutcome> {
  const form = new FormData();
  form.set("attemptId", attemptId);
  form.set("audio", audio);
  form.set("durationMs", String(Math.round(durationMs)));
  form.set("timeZone", getLocalTimeZone());

  if (micStartupMs !== undefined) {
    form.set("micStartupMs", String(Math.round(micStartupMs)));
  }

  if (usedHelp !== undefined) {
    form.set("usedHelp", String(usedHelp));
  }

  if (practice) {
    form.set("mistakeId", practice.mistakeId);
    form.set("practiceDurationMs", String(Math.round(practice.practiceDurationMs)));
    form.set("answerIds", JSON.stringify(practice.answerIds));

    for (const name of ["blockId", "goalId", "mockId", "roundId", "skillId"] as const) {
      const value = practice[name];

      if (value) {
        form.set(name, value);
      }
    }
  }

  if (studySessionId) {
    form.set("studySessionId", studySessionId);
  }

  if (usedHelp !== undefined) {
    form.set("usedHelp", String(usedHelp));
  }

  if (runId) {
    form.set("runId", runId);
  }

  if (blockId) {
    form.set("blockId", blockId);
  }

  const response = await postFromBrowser({
    body: form,
    path: `/v1/steps/${encodeURIComponent(stepId)}/spoken-answers`,
  });

  if (practice && response?.status === httpStatus.notFound) {
    return { status: "stale" };
  }

  return response ? toSpokenAnswerOutcome(response) : { status: "failed" };
}
