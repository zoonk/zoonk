"use client";

import {
  type BrandRequestInput,
  type BrandRequestView,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { type StartUnderstandingOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getFromBrowser, postFromBrowser } from "../lib/api/browser-api";
import { readRefusedLimit } from "../lib/api/refused-limit";
import { ensureGuestSession } from "../lib/guest/ensure-guest-session";

type Refusal = Exclude<
  StartUnderstandingOutcome,
  { status: "materialUnavailable" | "started" | "startFailed" }
>;

export type RequestOutcome =
  | { request: BrandRequestView; status: "sent" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | Refusal;

const FAILED = { status: "failed" } as const;

function readMissingMaterial(body: unknown): string[] | null {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  const ids = isJsonObject(details) ? details.sourceIds : null;

  return getString(error, "code") === "MATERIAL_UNAVAILABLE" && Array.isArray(ids)
    ? ids.filter((id) => typeof id === "string")
    : null;
}

function toRefusal({ body, status }: { body: unknown; status: number }): Refusal {
  const limit = readRefusedLimit({ body, status });

  if (!limit) {
    return FAILED;
  }

  if (limit.status === "limitReached") {
    return {
      availableAt: "availableAt" in limit ? (limit.availableAt ?? null) : null,
      period: limit.period ?? "day",
      status: "limitReached",
      tier: limit.tier,
    };
  }

  return limit;
}

async function readAnswer(response: Response | null) {
  const body: unknown = await response?.json().catch(() => null);
  return { body, ok: response?.ok ?? false, status: response?.status ?? 0 };
}

async function toRequestOutcome(response: Response | null): Promise<RequestOutcome> {
  const { body, ok, status } = await readAnswer(response);

  if (ok) {
    const request = brandRequestViewSchema.safeParse(body).data;
    return request ? { request, status: "sent" } : FAILED;
  }

  const sourceIds = readMissingMaterial(body);
  return sourceIds ? { sourceIds, status: "materialUnavailable" } : toRefusal({ body, status });
}

/** A visitor becomes a guest first, so what they ask is theirs and moves to their account. */
export async function sendCompanyRequest({
  companySlug,
  input,
}: {
  companySlug: string;
  input: BrandRequestInput;
}): Promise<RequestOutcome> {
  const guest = await ensureGuestSession();

  if (guest.status !== "ready") {
    return FAILED;
  }

  return toRequestOutcome(
    await postFromBrowser({
      body: input,
      path: `/v1/brands/${encodeURIComponent(companySlug)}/requests`,
    }),
  );
}

/** Null when it couldn't be read, or isn't this person's. */
export async function readCompanyRequest(requestId: string): Promise<BrandRequestView | null> {
  const { body, ok } = await readAnswer(await getFromBrowser(`/v1/brand-requests/${requestId}`));
  return ok ? (brandRequestViewSchema.safeParse(body).data ?? null) : null;
}

export async function retryCompanyRequest(requestId: string): Promise<RequestOutcome> {
  return toRequestOutcome(
    await postFromBrowser({ path: `/v1/brand-requests/${requestId}/generations` }),
  );
}

export async function startCompanyPlan(
  requestId: string,
): Promise<Refusal | { goalId: string; status: "started" }> {
  const { body, ok, status } = await readAnswer(
    await postFromBrowser({ path: `/v1/brand-requests/${requestId}/goals` }),
  );

  if (!ok) {
    return toRefusal({ body, status });
  }

  const goalId = getString(body, "goalId");
  return goalId ? { goalId, status: "started" } : FAILED;
}
