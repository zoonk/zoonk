"use client";

import {
  type AnswerOutcome,
  type OnboardingAnswer,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getPageLanguage } from "../../i18n/page-language";
import { sendFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

/**
 * Past this, a stalled connection says it didn't save instead of spinning: the API answers far
 * sooner.
 */
const ANSWER_DEADLINE_MS = 15_000;

/** Sending these again can't change the answer: they're refusals, not lost requests. */
function isRefusal(status: number): boolean {
  return (
    status >= httpStatus.badRequest &&
    status < httpStatus.internalError &&
    status !== httpStatus.unauthorized &&
    status !== httpStatus.tooManyRequests
  );
}

/**
 * From the browser, not a Server Action: the learner is on the next question while it saves, and
 * Next.js would send it behind the page's other actions and hold a navigation until it answers.
 * The reply is the goal's whole new setup.
 */
export async function answerOnboarding({
  goalId,
  input,
  tailor,
}: {
  goalId: string;
  input: OnboardingAnswer;
  tailor: boolean;
}): Promise<AnswerOutcome> {
  const signal = AbortSignal.timeout(ANSWER_DEADLINE_MS);
  const viewCheck = safeAsync(() => import("./path-onboarding-view-schema"));

  const response = await sendFromBrowser({
    body: input,
    keepalive: true,
    language: getPageLanguage(),
    method: "POST",
    path: `/v1/goals/${encodeURIComponent(goalId)}/onboarding/answers${tailor ? "?tailor=true" : ""}`,
    signal,
  });

  if (!response) {
    return { status: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);

  if (signal.aborted) {
    return { status: "failed" };
  }

  if (response.ok) {
    const { data: check } = await viewCheck;
    const view = check?.answeredOnboardingSchema.safeParse(body);

    if (!view?.success) {
      return { status: "failed" };
    }

    const { onboardingMissions, ...onboarding } = view.data;
    return { onboarding, onboardingMissions, status: "saved" };
  }

  return isRefusal(response.status)
    ? { limit: readRefusedLimit({ body, status: response.status }), status: "refused" }
    : { status: "failed" };
}
