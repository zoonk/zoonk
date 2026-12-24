"use server";

import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { postAsLearner } from "../lib/api/learner-api";
import { isBotGuest } from "../lib/bot/is-bot-guest";
import { logRefusedInput } from "../lib/refused-input";
import { type PlanOutcome, readErrorDetails, readPlanOutcome } from "./plan-outcome";

export type JobPlanOutcome =
  | Exclude<PlanOutcome, { status: "loginNeeded" }>
  | { hasOpenJobs: boolean; status: "closed" }
  | { status: "subscriptionNeeded" };

const prepareSchema = z.object({
  companySlug: z.string(),
  jobSlug: z.string(),
  language: z.enum(SUPPORTED_LOCALES),
  timeZone: z.string(),
});

/** Starts the plan that prepares someone for a company's job, which writes lessons for it. */
export async function prepareForJobAction(
  input: Unchecked<{ companySlug: string; jobSlug: string; language: string; timeZone: string }>,
): Promise<JobPlanOutcome> {
  const parsed = prepareSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("prepareForJobAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { reason: "signUpRequired", status: "limitReached" };
  }

  const { companySlug, jobSlug, language, timeZone } = parsed.data;

  const response = await postAsLearner({
    body: { language, timeZone },
    path: `/v1/brands/${encodeURIComponent(companySlug)}/openings/${encodeURIComponent(jobSlug)}/goals`,
  });

  const { code } = readErrorDetails(response.json);

  if (code === "OPENING_CLOSED") {
    // The list may still hold the job that just closed.
    const open = await listBrandOpenings(companySlug);
    return { hasOpenJobs: Boolean(open?.some(({ slug }) => slug !== jobSlug)), status: "closed" };
  }

  if (code === "PLUS_REQUIRED") {
    return { status: "subscriptionNeeded" };
  }

  const outcome = await readPlanOutcome(response);

  // Someone without a session yet needs an account, like a guest.
  return outcome.status === "loginNeeded"
    ? { reason: "signUpRequired", status: "limitReached" }
    : outcome;
}
