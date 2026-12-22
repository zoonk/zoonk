"use client";

import {
  type BrandRequestInput,
  type BrandRequestView,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { safeAsync } from "@zoonk/utils/error";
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

/** Null when it couldn't be read. */
export async function readCompanyRequest(requestId: string): Promise<BrandRequestView | null> {
  const response = await getFromBrowser(`/v1/brand-requests/${requestId}`);

  if (!response?.ok) {
    return null;
  }

  const { data: body } = await safeAsync<unknown>(() => response.json());
  return brandRequestViewSchema.safeParse(body).data ?? null;
}

export async function retryCompanyRequest(requestId: string): Promise<RequestOutcome> {
  const { data } = await safeAsync(() => retryCompanyRequestAction(requestId));
  return data ?? FAILED;
}

export async function startCompanyPlan(requestId: string): Promise<PlanOutcome> {
  const { data } = await safeAsync(() => startCompanyPlanAction(requestId));
  return data ?? FAILED;
}
