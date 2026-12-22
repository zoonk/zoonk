"use client";

import { postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { type CodeRunOutcome, type RunCode } from "@zoonk/player/lesson/lesson-player-types";
import { safeAsync } from "@zoonk/utils/error";

export const OFFLINE: CodeRunOutcome = { status: "offline" };

/**
 * From the browser, since a run takes seconds and would hold up the lesson's Server Actions. Reading
 * the run loads with the run, so a lesson without code doesn't carry it.
 */
export const requestCodeRun: RunCode = async ({ code, input, language, onPhase, requestId }) => {
  const [response, { data: reading }] = await Promise.all([
    postFromBrowser({ body: { code, input, language, requestId }, path: "/v1/code-runs" }),
    safeAsync(() => import("./code-run-outcome")),
  ]);

  return response && reading ? reading.toCodeRunOutcome({ onPhase, response }) : OFFLINE;
};
