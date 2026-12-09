"use client";

import { getPageLanguage } from "@/i18n/page-language";
import { pathGoalSchema } from "@zoonk/core/goals/goal-view-schema";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import {
  type AnswerOutcome,
  type OnboardingAnswer,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { type z } from "zod";
import { sendFromBrowser } from "../api/browser-api";

/** Past this, a stalled connection says it didn't save instead of spinning: the API answers in about 3 s at worst. */
const ANSWER_DEADLINE_MS = 15_000;

const stepsSchema = onboardingViewSchema.shape.steps.element.exclude(["schedule"]).array();

const pathOnboardingViewSchema = onboardingViewSchema
  .omit({ recommendedMinutes: true, startsOnRecommended: true, timeChoices: true })
  .extend({
    decidesWhatFollows: stepsSchema,
    goal: pathGoalSchema,
    steps: stepsSchema,
  }) satisfies z.ZodType<PathOnboardingView>;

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
  input: OnboardingAnswer;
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
    const view = pathOnboardingViewSchema.safeParse(body);
    return view.success ? { onboarding: view.data, status: "saved" } : { status: "failed" };
  }

  return isRefusal(response.status) ? { status: "refused" } : { status: "failed" };
}
