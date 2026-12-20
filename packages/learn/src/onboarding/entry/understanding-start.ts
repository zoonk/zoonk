import { type PathGoalCreateInput } from "@zoonk/core/goals/goal-path-contract";
import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import {
  type SentMaterial,
  type StartUnderstandingOutcome,
  type UnderstandingActions,
} from "../onboarding-actions";
import { type OnboardingAttempt, linkOnboardingAttempt } from "./attempt-clock";

/**
 * Drafts this tab's click sent, by id. A reload forgets them, so a draft opened later waits for the
 * learner's own tap.
 */
type SentGoal = { pending: boolean; prompt: string; sentAt: number; owner?: symbol };

const sentGoals = new Map<string, SentGoal>();

export function getSentGoal(draftId: string): Omit<SentGoal, "owner"> | null {
  const sent = sentGoals.get(draftId);
  return sent ? { pending: sent.pending, prompt: sent.prompt, sentAt: sent.sentAt } : null;
}

/**
 * A cleanup replay can reclaim it in the same turn; leaving or replacing the draft revokes it
 * before the next task.
 */
export function holdSentGoal(draftId: string): () => void {
  const sent = sentGoals.get(draftId);

  if (!sent) {
    return function releaseUnknownGoal() {
      // A reloaded draft has no click to release.
    };
  }

  const owner = Symbol("sent goal screen");
  sent.owner = owner;

  return () => {
    queueMicrotask(() => {
      if (sentGoals.get(draftId) === sent && sent.owner === owner) {
        forgetSentGoal(draftId);
      }
    });
  };
}

export function forgetSentGoal(draftId: string): void {
  sentGoals.delete(draftId);
}

export function takeSentGoal(draftId: string): number | null {
  const sentAt = sentGoals.get(draftId)?.sentAt ?? null;
  sentGoals.delete(draftId);
  return sentAt;
}

/** A goal sent from another page, still on its way: `/start` shows it waiting until it takes the outcome. */
export type HandedOffGoal = {
  attemptId?: string;
  goal: string;
  outcome: Promise<StartUnderstandingOutcome>;
  sentAt: number;
};

let handedOff: HandedOffGoal | null = null;

export function handOffGoal(goal: Omit<HandedOffGoal, "sentAt">): void {
  handedOff = { ...goal, sentAt: Date.now() };
}

export function getHandedOffGoal(): HandedOffGoal | null {
  return handedOff;
}

export function forgetHandedOffGoal(goal: HandedOffGoal): void {
  if (handedOff === goal) {
    handedOff = null;
  }
}

export function getExplanationGoalInput({
  draft,
  language,
  question,
}: {
  draft: OnboardingDraftView;
  language: string;
  question: string;
}): PathGoalCreateInput {
  return {
    goals: [
      {
        details: { onboardingId: draft.id, question: draft.prompt },
        kind: "explain",
        language,
        prompt: draft.prompt,
        title: question,
      },
    ],
    timeZone: getLocalTimeZone(),
  };
}

export async function sendGoal({
  answering,
  attempt,
  goal,
  language,
  material,
  signal,
  understanding,
}: {
  answering?: Parameters<UnderstandingActions["start"]>[0]["answering"];
  attempt?: OnboardingAttempt;
  goal: string;
  language: string;
  material?: SentMaterial;
  signal?: AbortSignal;
  understanding: Pick<UnderstandingActions, "start">;
}): Promise<StartUnderstandingOutcome> {
  // Home loads its actions lazily; leaving before that finishes must not submit afterward.
  if (signal?.aborted) {
    return { status: "failed" };
  }

  const sentAt = attempt?.submittedAt ?? Date.now();

  const { data } = await safeAsync(() =>
    understanding.start({ goal, language, ...material, ...(answering && { answering }) }),
  );

  const outcome: StartUnderstandingOutcome = data ?? { status: "failed" };

  if (attempt && (outcome.status === "started" || outcome.status === "startFailed")) {
    linkOnboardingAttempt({ attempt, draftId: outcome.draft.id });
  }

  if (outcome.status === "started" && !signal?.aborted) {
    sentGoals.set(outcome.draft.id, {
      pending: outcome.draft.status === "understanding",
      prompt: goal,
      sentAt,
    });
  }

  return outcome;
}
