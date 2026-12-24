"use server";

import {
  type BrandRequestInput,
  type BrandRequestView,
  brandRequestInputSchema,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { httpStatus } from "@zoonk/utils/http-status";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { type LearnerApiResponse, postAsLearner } from "../lib/api/learner-api";
import { isBotGuest } from "../lib/bot/is-bot-guest";
import { logRefusedInput } from "../lib/refused-input";
import {
  LOGIN_NEEDED,
  type PlanOutcome,
  type Refusal,
  readErrorDetails,
  readPlanOutcome,
  toRefusal,
} from "./plan-outcome";

export type RequestOutcome =
  | { request: BrandRequestView; status: "sent" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { status: "gone" }
  | { status: "loginNeeded" }
  | Refusal;

function readMissingMaterial(body: unknown): string[] | null {
  const { code, details } = readErrorDetails(body);
  const ids = details?.sourceIds;

  return code === "MATERIAL_UNAVAILABLE" && Array.isArray(ids)
    ? ids.filter((id) => typeof id === "string")
    : null;
}

function toRequestOutcome(response: LearnerApiResponse): RequestOutcome {
  if (response.ok) {
    const request = brandRequestViewSchema.safeParse(response.json).data;
    return request ? { request, status: "sent" } : { status: "failed" };
  }

  // What it was sent to is gone: the page was taken down, or the suggestion they pressed was.
  if (response.status === httpStatus.notFound) {
    return { status: "gone" };
  }

  if (response.status === LOGIN_NEEDED) {
    return { status: "loginNeeded" };
  }

  const sourceIds = readMissingMaterial(response.json);
  return sourceIds ? { sourceIds, status: "materialUnavailable" } : toRefusal(response);
}

const sendSchema = z.object({ companySlug: z.string(), input: brandRequestInputSchema });

/** Sends what a person brought to a company's page. Reading it spends, so a bot is turned away. */
export async function sendCompanyRequestAction(
  request: Unchecked<{ companySlug: string; input: BrandRequestInput }>,
): Promise<RequestOutcome> {
  const parsed = sendSchema.safeParse(request);

  if (!parsed.success) {
    await logRefusedInput("sendCompanyRequestAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { status: "signUpRequired" };
  }

  const { companySlug, input } = parsed.data;

  return toRequestOutcome(
    await postAsLearner({
      body: input,
      path: `/v1/brands/${encodeURIComponent(companySlug)}/requests`,
    }),
  );
}

export async function retryCompanyRequestAction(
  requestId: Unchecked<string>,
): Promise<RequestOutcome> {
  if (!isUuid(requestId)) {
    return { status: "failed" };
  }

  return (await isBotGuest())
    ? { status: "signUpRequired" }
    : toRequestOutcome(
        await postAsLearner({ path: `/v1/brand-requests/${requestId}/generations` }),
      );
}

export async function startCompanyPlanAction(requestId: Unchecked<string>): Promise<PlanOutcome> {
  if (!isUuid(requestId)) {
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { reason: "signUpRequired", status: "limitReached" };
  }

  return readPlanOutcome(await postAsLearner({ path: `/v1/brand-requests/${requestId}/goals` }));
}
