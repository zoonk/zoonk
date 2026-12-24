import "server-only";
import { getGoalsCacheTag } from "@zoonk/core/cache/tags";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import {
  type GoalLimit,
  type StartUnderstandingOutcome,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { updateTag } from "next/cache";
import { type LearnerApiResponse } from "../lib/api/learner-api";
import { readRefusedLimit } from "../lib/api/refused-limit";
import { toGoalStartFailure } from "../lib/goals/goal-limit-reason";

export type Refusal = Exclude<
  StartUnderstandingOutcome,
  { status: "materialUnavailable" | "started" | "startFailed" }
>;

/** A goal limit keeps its reason, so the screen says what would make room for the plan. */
export type PlanOutcome =
  | ({ status: "limitReached" } & GoalLimit)
  | { status: "failed" }
  | { companySlug: string; status: "consentNeeded" }
  | { goalId: string; status: "started" }
  | { status: "gone" }
  /** Nobody is logged in here, or they haven't accepted yet what this site's company sees. */
  | { status: "loginNeeded" };

/** The API found no session: this person logs in, or accepts what the company sees, first. */
export const LOGIN_NEEDED = 401;

/** What the API's error says beside its code. */
export function readErrorDetails(body: unknown) {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  return { code: getString(error, "code"), details: isJsonObject(details) ? details : null };
}

export function toRefusal({ json, status }: LearnerApiResponse): Refusal {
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

/**
 * A plan with a company that started, or the one thing it still needs. The API made the plan, so
 * this app's copies of "no plan here yet" go with it, the pages a browser preloaded included.
 */
export async function readPlanOutcome(response: LearnerApiResponse): Promise<PlanOutcome> {
  if (response.ok) {
    const session = await getLearnerSession();

    if (session) {
      updateTag(getGoalsCacheTag(session.user.id));
    }

    const goalId = getString(response.json, "goalId");
    return goalId ? { goalId, status: "started" } : { status: "failed" };
  }

  if (response.status === httpStatus.notFound) {
    return { status: "gone" };
  }

  if (response.status === LOGIN_NEEDED) {
    return { status: "loginNeeded" };
  }

  const { code, details } = readErrorDetails(response.json);
  const companySlug = code === "CONSENT_NEEDED" ? getString(details, "brandSlug") : null;

  return companySlug ? { companySlug, status: "consentNeeded" } : toGoalStartFailure(response.json);
}
