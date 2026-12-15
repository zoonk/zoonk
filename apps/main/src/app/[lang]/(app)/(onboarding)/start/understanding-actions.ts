"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { refusedLimitSchema } from "@/lib/api/refused-limit-schema";
import { isBotGuest } from "@/lib/bot/is-bot-guest";
import { logRefusedInput } from "@/lib/refused-input";
import { type AllowanceLimit } from "@zoonk/core/entitlements/contract";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { getOnboardingDraft } from "@zoonk/core/view-models/onboarding/get-onboarding-draft";
import {
  type OnboardingDraftView,
  goalUnderstandingInputSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { pathOnboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { onboardingDraftViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import { revisePathOnboardingDraft } from "@zoonk/core/view-models/onboarding/revise-onboarding-draft";
import { startGoalUnderstanding } from "@zoonk/core/view-models/onboarding/start-goal-understanding";
import { type StartUnderstandingOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

/** The run's start is awaited, so a start that failed is shown with a retry. */

const TOO_MANY_REQUESTS = 429;

const signUpRequiredSchema = z.object({
  error: z.object({ code: z.literal(LESSON_PLAYER_ERROR_CODES.signUpRequired) }),
});

const limitSchema = z.object({
  error: z.object({ details: z.object({ limit: refusedLimitSchema }) }),
});

const GOAL_LIMITS = new Set(["activeGoals", "goal"]);

function toLimitOutcome({
  availableAt,
  period,
  resource,
  tier,
}: Pick<AllowanceLimit, "period" | "tier"> & {
  availableAt?: Date | string | null;
  resource: string;
}): StartUnderstandingOutcome {
  if (tier === "guest" && GOAL_LIMITS.has(resource)) {
    return { status: "needsAccount" };
  }

  const at = availableAt instanceof Date ? availableAt.toISOString() : availableAt;
  return { availableAt: at ?? null, period, status: "limitReached", tier };
}

/** When the API's slow-down answer can't be read. */
const DEFAULT_RETRY_AFTER_SECONDS = 60;

const slowDownSchema = z.object({
  error: z.object({ details: z.object({ retryAfterSeconds: z.number() }) }),
});

async function startRun(draft: OnboardingDraftView): Promise<StartUnderstandingOutcome> {
  const response = await postAsLearner({
    path: `/v1/goal-understandings/${encodeURIComponent(draft.id)}/generations`,
  });

  if (response.ok) {
    const started = onboardingDraftViewSchema.safeParse(response.json);
    return { draft: started.data ?? draft, status: "started" };
  }

  if (signUpRequiredSchema.safeParse(response.json).success) {
    return { status: "signUpRequired" };
  }

  const limit = limitSchema.safeParse(response.json).data?.error.details.limit;

  if (limit) {
    return toLimitOutcome(limit);
  }

  if (response.status === TOO_MANY_REQUESTS) {
    const retryAfterSeconds =
      slowDownSchema.safeParse(response.json).data?.error.details.retryAfterSeconds ??
      DEFAULT_RETRY_AFTER_SECONDS;

    return { retryAfterSeconds, status: "slowDown" };
  }

  return { draft, status: "startFailed" };
}

export async function startUnderstandingAction(input: unknown): Promise<StartUnderstandingOutcome> {
  const parsed = goalUnderstandingInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("startUnderstandingAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { status: "signUpRequired" };
  }

  const { data: result, error } = await safeAsync(() => startGoalUnderstanding(parsed.data));

  if (error) {
    reportFailure("Failed to save a typed goal", { error, key: "startUnderstandingAction" });
    return { status: "failed" };
  }

  if (result.status === "understanding") {
    return startRun(result.draft);
  }

  if (result.status === "understood") {
    return { draft: result.draft, status: "started" };
  }

  if (result.status === "limitReached") {
    return toLimitOutcome(result.limit);
  }

  return result.status === "slowDown" ||
    result.status === "signUpRequired" ||
    result.status === "materialUnavailable"
    ? result
    : { status: "failed" };
}

export async function getUnderstandingAction(draftId: string): Promise<OnboardingDraftView | null> {
  if (!isUuid(draftId)) {
    return null;
  }

  const { data: result, error } = await safeAsync(() => getOnboardingDraft({ draftId }));

  if (error) {
    reportFailure("Failed to read a goal draft", { error, key: "getUnderstandingAction" });
    return null;
  }

  return result.status === "ready" ? result.draft : null;
}

export async function retryUnderstandingAction(
  draftId: string,
): Promise<StartUnderstandingOutcome> {
  const draft = await getUnderstandingAction(draftId);

  if (!draft) {
    return { status: "failed" };
  }

  if (draft.status !== "understood" && (await isBotGuest())) {
    return { status: "signUpRequired" };
  }

  return draft.status === "understood" ? { draft, status: "started" } : startRun(draft);
}

export async function reviseUnderstandingAction(
  draftId: string,
  edit: unknown,
): Promise<OnboardingDraftView | null> {
  const parsed = pathOnboardingDraftEditSchema.safeParse(edit);

  if (!parsed.success || !isUuid(draftId)) {
    await logRefusedInput("reviseUnderstandingAction", parsed.error);
    return null;
  }

  const { data: result, error } = await safeAsync(() =>
    revisePathOnboardingDraft({ draftId, edit: parsed.data }),
  );

  if (error) {
    reportFailure("Failed to save a fix to a goal draft", {
      error,
      key: "reviseUnderstandingAction",
    });

    return null;
  }

  if (result.status === "invalid") {
    await logRefusedInput("reviseUnderstandingAction");
  }

  if (result.status !== "revised") {
    return null;
  }

  return result.draft;
}
