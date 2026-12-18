"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { isBotGuest } from "@/lib/bot/is-bot-guest";
import { toGoalStartFailure } from "@/lib/goals/goal-limit-reason";
import { readRevealedPlan } from "@/lib/goals/revealed-plan";
import { sentOnboardingMissionsSchema } from "@/lib/onboarding-missions/sent-onboarding-missions";
import { logRefusedInput } from "@/lib/refused-input";
import { pathGoalCreateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { updatePathGoal } from "@zoonk/core/goals/update-goal";
import { instrumentWaitlistJoinSchema } from "@zoonk/core/instrument-waitlist/instrument-waitlist-contract";
import { joinInstrumentWaitlist } from "@zoonk/core/instrument-waitlist/join-instrument-waitlist";
import { answerPlacementQuestion } from "@zoonk/core/learner/placement/answer-placement-question";
import { finishGoalPlacement } from "@zoonk/core/learner/placement/finish-goal-placement";
import {
  type FocusTestView,
  placementSittingInputSchema,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { getGoalPlacement } from "@zoonk/core/learner/placement/get-goal-placement";
import {
  placementAnswerInputSchema,
  placementCompletionInputSchema,
} from "@zoonk/core/learner/placement/placement-contract";
import { startPlacementSitting } from "@zoonk/core/learner/placement/start-placement-sitting";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { learningProfileUpdateSchema } from "@zoonk/core/profile/learning-profile-contract";
import { updateLearningProfile } from "@zoonk/core/profile/update-learning-profile";
import { onboardingFirstLessonSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { releaseConfirmedSetupInputSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { releaseConfirmedSetup } from "@zoonk/core/view-models/onboarding/revise-onboarding-draft";
import {
  type CreateGoalsOutcome,
  type PlacementOutcome,
  type PlanOutcome,
  type WaitlistOutcome,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { type PlacementFinishOutcome } from "@zoonk/learn/placement-test/placement-test-actions";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toPlacementOutcome } from "./placement-outcome";

/** Failures become outcomes the screens can say, never thrown errors. */

const createdGoalsSchema = z.object({
  firstLesson: onboardingFirstLessonSchema.nullable(),
  goals: z.array(z.object({ id: z.string() })),
  onboardingMissions: sentOnboardingMissionsSchema,
});

const generationSchema = z.object({ generationId: z.string() });

export async function createOnboardingGoalsAction(input: unknown): Promise<CreateGoalsOutcome> {
  const parsed = pathGoalCreateInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("createOnboardingGoalsAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { reason: "signUpRequired", status: "limitReached" };
  }

  const response = await postAsLearner({ body: parsed.data, path: "/v1/goals" });

  if (!response.ok) {
    return toGoalStartFailure(response.json);
  }

  const created = createdGoalsSchema.safeParse(response.json).data;
  const main = created?.goals[0];

  if (!main) {
    return { status: "failed" };
  }

  return {
    firstLesson: created.firstLesson,
    goalId: main.id,
    goalIds: created.goals.map(({ id }) => id),
    onboardingMissions: created.onboardingMissions,
    status: "created",
  };
}

export async function getPlacementAction({
  goalId,
}: {
  goalId: string;
}): Promise<PlacementOutcome> {
  if (!isUuid(goalId)) {
    return { status: "failed" };
  }

  const result = await getGoalPlacement({ goalId });

  return result.status === "ready" ? toPlacementOutcome(result.placement) : { status: "failed" };
}

/**
 * Opens an exam goal's next sitting, or a course's test; asked again, it answers with the one
 * already open.
 */
export async function startPlacementSittingAction({
  goalId,
  ...input
}: {
  goalId: string;
  timeZone: string;
}): Promise<PlacementOutcome> {
  const parsed = placementSittingInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("startPlacementSittingAction", parsed.error);
    return { status: "failed" };
  }

  const result = await startPlacementSitting({ goalId, input: parsed.data });

  return result.status === "ready" ? toPlacementOutcome(result.placement) : { status: "failed" };
}

export async function answerPlacementAction({
  goalId,
  ...input
}: {
  answer: unknown;
  attemptId?: string;
  durationMs: number;
  goalId: string;
  itemId: string;
  timeZone: string;
}): Promise<PlacementOutcome> {
  const parsed = placementAnswerInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("answerPlacementAction", parsed.error);
    return { status: "failed" };
  }

  const result = await answerPlacementQuestion({ goalId, input: parsed.data });

  return result.status === "ready" ? toPlacementOutcome(result.placement) : { status: "failed" };
}

/** Null when it wasn't saved. An exam goal's finish carries its Focus test as it stands after it. */
export async function finishPlacementAction({
  goalId,
  ...input
}: {
  answered?: number;
  attemptId?: string;
  fromScratch: boolean;
  goalId: string;
  timeZone: string;
}): Promise<{
  focusTest: FocusTestView | null;
  onboardingMissions: OnboardingMissionsView | null;
} | null> {
  const parsed = placementCompletionInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("finishPlacementAction", parsed.error);
    return null;
  }

  const result = await finishGoalPlacement({ goalId, input: parsed.data });

  return result.status === "ready"
    ? { focusTest: result.completion.focusTest, onboardingMissions: result.onboardingMissions }
    : null;
}

export async function finishPlacementTestAction({
  goalId,
  ...input
}: {
  answered?: number;
  attemptId: string;
  goalId: string;
  timeZone: string;
}): Promise<PlacementFinishOutcome> {
  const parsed = placementCompletionInputSchema.safeParse({ ...input, fromScratch: false });

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("finishPlacementTestAction", parsed.error);
    return { status: "failed" };
  }

  const finished = await finishGoalPlacement({ goalId, input: parsed.data });

  if (finished.status === "staleAttempt") {
    return { status: "stale" };
  }

  if (finished.status !== "ready") {
    return { status: "failed" };
  }

  const { completion } = finished;

  return {
    changeId: completion.changeId,
    ...(completion.heldUntilTomorrow && { heldUntilTomorrow: completion.heldUntilTomorrow }),
    lessonsSkipped: completion.lessonsSkipped,
    onboardingMissions: finished.onboardingMissions,
    result: completion.result ?? null,
    status: "finished",
  };
}

export async function getPlanAction(goalId: string): Promise<PlanOutcome> {
  if (!isUuid(goalId)) {
    return { status: "failed" };
  }

  const revealed = await readRevealedPlan(goalId);
  return revealed ? { ...revealed, status: "ready" } : { status: "failed" };
}

export async function joinWaitlistAction(input: unknown): Promise<WaitlistOutcome> {
  const parsed = instrumentWaitlistJoinSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("joinWaitlistAction", parsed.error);
    return "failed";
  }

  const result = await joinInstrumentWaitlist(parsed.data);

  if (result.status === "joined" || result.status === "signInRequired") {
    return result.status;
  }

  return "failed";
}

export async function releaseSetupAction(input: unknown) {
  const parsed = releaseConfirmedSetupInputSchema.extend({ draftId: uuidSchema() }).parse(input);

  const result = await releaseConfirmedSetup(parsed);

  if (result.status === "limitReached") {
    const { availableAt, period, tier } = result.limit;

    return {
      availableAt: availableAt?.toISOString() ?? null,
      period,
      status: result.status,
      tier,
    } as const;
  }

  return result.status === "conflict" || result.status === "unauthorized"
    ? ({ status: "failed" } as const)
    : result;
}

/** A first goal's buddy, saved as Preferences saves it, before the goal is made. */
export async function saveOnboardingBuddyAction(buddy: unknown): Promise<boolean> {
  const parsed = learningProfileUpdateSchema.safeParse({ buddy });

  if (!parsed.success) {
    await logRefusedInput("saveOnboardingBuddy", parsed.error);
    return false;
  }

  const result = await updateLearningProfile(parsed.data);
  return result.status === "updated";
}

export async function startOverAction(goalIds: unknown): Promise<void> {
  const ids = Array.isArray(goalIds)
    ? goalIds.filter((id): id is string => typeof id === "string" && isUuid(id))
    : [];

  await Promise.all(ids.map((goalId) => updatePathGoal({ goalId, input: { status: "archived" } })));
}

export async function retryGenerationAction(goalId: string): Promise<string | null> {
  if (!isUuid(goalId)) {
    return null;
  }

  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(goalId)}/generations`,
  });

  return generationSchema.safeParse(response.json).data?.generationId ?? null;
}
