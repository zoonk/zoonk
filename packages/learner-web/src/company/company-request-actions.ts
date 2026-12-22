"use server";

import {
  type BrandRequestInput,
  type BrandRequestView,
  brandRequestInputSchema,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { getGoalsCacheTag } from "@zoonk/core/cache/tags";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { type StartUnderstandingOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { updateTag } from "next/cache";
import { type LearnerApiResponse, postAsLearner } from "../lib/api/learner-api";
import { readRefusedLimit } from "../lib/api/refused-limit";
import { isBotGuest } from "../lib/bot/is-bot-guest";
import { logRefusedInput } from "../lib/refused-input";

type Refusal = Exclude<
  StartUnderstandingOutcome,
  { status: "materialUnavailable" | "started" | "startFailed" }
>;

export type RequestOutcome =
  | { request: BrandRequestView; status: "sent" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | Refusal;

export type PlanOutcome =
  | Refusal
  | { companySlug: string; status: "consentNeeded" }
  | { goalId: string; status: "started" };

/** The company whose notice the person hasn't accepted, when that's what stopped the plan. */
function readMissingConsent(body: unknown): string | null {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  return getString(error, "code") === "CONSENT_NEEDED" ? getString(details, "brandSlug") : null;
}

function readMissingMaterial(body: unknown): string[] | null {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  const ids = isJsonObject(details) ? details.sourceIds : null;

  return getString(error, "code") === "MATERIAL_UNAVAILABLE" && Array.isArray(ids)
    ? ids.filter((id) => typeof id === "string")
    : null;
}

function toRefusal({ json, status }: LearnerApiResponse): Refusal {
  const limit = readRefusedLimit({ body: json, status: status ?? 0 });

  if (!limit) {
    return { status: "failed" };
  }

  return limit.status === "limitReached"
    ? {
        availableAt: "availableAt" in limit ? (limit.availableAt ?? null) : null,
        period: limit.period ?? "day",
        status: "limitReached",
        tier: limit.tier,
      }
    : limit;
}

function toRequestOutcome(response: LearnerApiResponse): RequestOutcome {
  if (response.ok) {
    const request = brandRequestViewSchema.safeParse(response.json).data;
    return request ? { request, status: "sent" } : { status: "failed" };
  }

  const sourceIds = readMissingMaterial(response.json);
  return sourceIds ? { sourceIds, status: "materialUnavailable" } : toRefusal(response);
}

/** Sends what a person brought to a company's page. Reading it spends, so a bot is turned away. */
export async function sendCompanyRequestAction({
  companySlug,
  input,
}: {
  companySlug: string;
  input: BrandRequestInput;
}): Promise<RequestOutcome> {
  const parsed = brandRequestInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("sendCompanyRequestAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { status: "signUpRequired" };
  }

  return toRequestOutcome(
    await postAsLearner({
      body: parsed.data,
      path: `/v1/brands/${encodeURIComponent(companySlug)}/requests`,
    }),
  );
}

export async function retryCompanyRequestAction(requestId: string): Promise<RequestOutcome> {
  if (!isUuid(requestId)) {
    return { status: "failed" };
  }

  return (await isBotGuest())
    ? { status: "signUpRequired" }
    : toRequestOutcome(
        await postAsLearner({ path: `/v1/brand-requests/${requestId}/generations` }),
      );
}

export async function startCompanyPlanAction(requestId: string): Promise<PlanOutcome> {
  if (!isUuid(requestId)) {
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { status: "signUpRequired" };
  }

  const response = await postAsLearner({ path: `/v1/brand-requests/${requestId}/goals` });

  if (!response.ok) {
    const companySlug = readMissingConsent(response.json);
    return companySlug ? { companySlug, status: "consentNeeded" } : toRefusal(response);
  }

  // The API made the plan, so this app's copies of "no plan here yet" go now, preloaded pages too.
  const session = await getLearnerSession();

  if (session) {
    updateTag(getGoalsCacheTag(session.user.id));
  }

  const goalId = getString(response.json, "goalId");
  return goalId ? { goalId, status: "started" } : { status: "failed" };
}
