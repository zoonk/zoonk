"use server";

import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { getOnboardingDraft } from "@zoonk/core/view-models/onboarding/get-onboarding-draft";
import {
  type OnboardingDraftView,
  goalUnderstandingInputSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { pathOnboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { onboardingDraftViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import { revisePathOnboardingDraft } from "@zoonk/core/view-models/onboarding/revise-onboarding-draft";
import { type StartUnderstandingOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { postAsLearner } from "../lib/api/learner-api";
import { refusedLimitSchema } from "../lib/api/refused-limit-schema";
import { isBotGuest } from "../lib/bot/is-bot-guest";
import { logRefusedInput } from "../lib/refused-input";

/** The run's start is awaited, so a start that failed is shown with a retry. */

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
}: z.infer<typeof refusedLimitSchema>): StartUnderstandingOutcome {
  if (tier === "guest" && GOAL_LIMITS.has(resource)) {
    return { status: "needsAccount" };
  }

  return { availableAt: availableAt ?? null, period, status: "limitReached", tier };
}

/** When the API's slow-down answer can't be read. */
const DEFAULT_RETRY_AFTER_SECONDS = 60;

const slowDownSchema = z.object({
  error: z.object({ details: z.object({ retryAfterSeconds: z.number() }) }),
});

const missingMaterialSchema = z.object({
  error: z.object({
    code: z.literal("MATERIAL_UNAVAILABLE"),
    details: z.object({ sourceIds: z.array(z.string()) }),
  }),
});

async function startRun(
  input: Parameters<typeof postAsLearner>[0],
  draft?: OnboardingDraftView,
): Promise<StartUnderstandingOutcome> {
  const response = await postAsLearner(input);

  if (response.ok) {
    const started = onboardingDraftViewSchema.safeParse(response.json).data ?? draft;
    return started ? { draft: started, status: "started" } : { status: "failed" };
  }

  const missing = missingMaterialSchema.safeParse(response.json).data;

  if (missing) {
    return { sourceIds: missing.error.details.sourceIds, status: "materialUnavailable" };
  }

  if (signUpRequiredSchema.safeParse(response.json).success) {
    return { status: "signUpRequired" };
  }

  const limit = limitSchema.safeParse(response.json).data?.error.details.limit;

  if (limit) {
    return toLimitOutcome(limit);
  }

  if (response.status === httpStatus.tooManyRequests) {
    const retryAfterSeconds =
      slowDownSchema.safeParse(response.json).data?.error.details.retryAfterSeconds ??
      DEFAULT_RETRY_AFTER_SECONDS;

    return { retryAfterSeconds, status: "slowDown" };
  }

  return draft ? { draft, status: "startFailed" } : { status: "failed" };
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

  return startRun({ body: parsed.data, path: "/v1/goal-understandings" });
}

export async function getUnderstandingAction(
  draftId: Unchecked<string>,
): Promise<OnboardingDraftView | null> {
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
  draftId: Unchecked<string>,
): Promise<StartUnderstandingOutcome> {
  const draft = await getUnderstandingAction(draftId);

  if (!draft) {
    return { status: "failed" };
  }

  if (draft.status !== "understood" && (await isBotGuest())) {
    return { status: "signUpRequired" };
  }

  return draft.status === "understood"
    ? { draft, status: "started" }
    : startRun(
        { path: `/v1/goal-understandings/${encodeURIComponent(draft.id)}/generations` },
        draft,
      );
}

export async function reviseUnderstandingAction(
  draftId: Unchecked<string>,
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
