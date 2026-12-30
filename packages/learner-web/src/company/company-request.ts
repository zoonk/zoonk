"use client";

import { type BrandRequestInput } from "@zoonk/core/brands/problems/brand-request-contract";
import { safeAsync } from "@zoonk/utils/error";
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

export async function retryCompanyRequest(requestId: string): Promise<RequestOutcome> {
  const { data } = await safeAsync(() => retryCompanyRequestAction(requestId));
  return data ?? FAILED;
}

export async function startCompanyPlan(requestId: string): Promise<PlanOutcome> {
  const { data } = await safeAsync(() => startCompanyPlanAction(requestId));
  return data ?? FAILED;
}
