"use server";

import { isValidLocale } from "@zoonk/utils/locale";
import { postAsLearner } from "../lib/api/learner-api";
import { isBotGuest } from "../lib/bot/is-bot-guest";
import { type PlanOutcome, readErrorDetails, readPlanOutcome } from "./plan-outcome";

const UNAUTHORIZED = 401;

export type JobPlanOutcome = PlanOutcome | { status: "closed" | "subscriptionNeeded" };

/** Starts the plan that prepares someone for a company's job, which writes lessons for it. */
export async function prepareForJobAction({
  companySlug,
  jobSlug,
  language,
  timeZone,
}: {
  companySlug: string;
  jobSlug: string;
  language: string;
  timeZone: string;
}): Promise<JobPlanOutcome> {
  if (!isValidLocale(language)) {
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { reason: "signUpRequired", status: "limitReached" };
  }

  const response = await postAsLearner({
    body: { language, timeZone },
    path: `/v1/brands/${encodeURIComponent(companySlug)}/openings/${encodeURIComponent(jobSlug)}/goals`,
  });

  const { code } = readErrorDetails(response.json);

  if (code === "OPENING_CLOSED") {
    return { status: "closed" };
  }

  if (code === "PLUS_REQUIRED") {
    return { status: "subscriptionNeeded" };
  }

  // Someone without a session yet needs an account, like a guest.
  return response.status === UNAUTHORIZED
    ? { reason: "signUpRequired", status: "limitReached" }
    : readPlanOutcome(response);
}
