"use client";

import { getPageLanguage } from "@/i18n/page-language";
import { type OnboardingAnswerInput } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { type AnswerOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { z } from "zod";
import { sendFromBrowser } from "../api/browser-api";

/** Past this, a stalled connection says it didn't save instead of spinning: the API answers in about 3 s at worst. */
const ANSWER_DEADLINE_MS = 15_000;

const dayTooShortSchema = z.object({
  error: z.object({
    code: z.literal("DAY_TOO_SHORT"),
    details: z.object({ goals: z.number(), minutes: z.number() }),
  }),
});

const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;

/** Sending these again can't change the answer: they're refusals, not lost requests. */
function isRefusal(status: number): boolean {
  return (
    status >= BAD_REQUEST &&
    status < SERVER_ERROR &&
    status !== UNAUTHORIZED &&
    status !== TOO_MANY_REQUESTS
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
}: {
  goalId: string;
  input: OnboardingAnswerInput;
}): Promise<AnswerOutcome> {
  const signal = AbortSignal.timeout(ANSWER_DEADLINE_MS);

  const response = await sendFromBrowser({
    body: input,
    keepalive: true,
    language: getPageLanguage(),
    method: "POST",
    path: `/v1/goals/${encodeURIComponent(goalId)}/onboarding/answers`,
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
    const view = onboardingViewSchema.safeParse(body);
    return view.success ? { onboarding: view.data, status: "saved" } : { status: "failed" };
  }

  const dayTooShort = dayTooShortSchema.safeParse(body).data?.error.details;

  if (dayTooShort) {
    return { ...dayTooShort, status: "dayTooShort" };
  }

  return isRefusal(response.status) ? { status: "refused" } : { status: "failed" };
}
