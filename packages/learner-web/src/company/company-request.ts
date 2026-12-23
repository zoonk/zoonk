"use client";

import {
  type BrandRequestInput,
  type BrandRequestView,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getFromBrowser } from "../lib/api/browser-api";
import { ensureGuestSession } from "../lib/guest/ensure-guest-session";
import {
  type RequestOutcome,
  retryCompanyRequestAction,
  sendCompanyRequestAction,
  startCompanyPlanAction,
} from "./company-request-actions";
import { type PlanOutcome } from "./plan-outcome";

export type { RequestOutcome } from "./company-request-actions";

const FAILED = { status: "failed" } as const;

/** A visitor becomes a guest first, so what they ask is theirs and moves to their account. */
export async function sendCompanyRequest(ask: {
  companySlug: string;
  input: BrandRequestInput;
}): Promise<RequestOutcome> {
  const guest = await ensureGuestSession();

  if (guest.status !== "ready") {
    return FAILED;
  }

  const { data } = await safeAsync(() => sendCompanyRequestAction(ask));
  return data ?? FAILED;
}

const UNAUTHORIZED = 401;
const GONE_STATUSES = new Set<number>([UNAUTHORIZED, httpStatus.notFound]);

/** Null when it isn't this person's anymore, such as after they logged out. Throws when it couldn't be read. */
export async function readCompanyRequest(requestId: string): Promise<BrandRequestView | null> {
  const response = await getFromBrowser(`/v1/brand-requests/${requestId}`);

  if (response && GONE_STATUSES.has(response.status)) {
    return null;
  }

  if (!response?.ok) {
    throw new Error("A company request couldn't be read");
  }

  return brandRequestViewSchema.parse(await response.json());
}

export async function retryCompanyRequest(requestId: string): Promise<RequestOutcome> {
  const { data } = await safeAsync(() => retryCompanyRequestAction(requestId));
  return data ?? FAILED;
}

export async function startCompanyPlan(requestId: string): Promise<PlanOutcome> {
  const { data } = await safeAsync(() => startCompanyPlanAction(requestId));
  return data ?? FAILED;
}
