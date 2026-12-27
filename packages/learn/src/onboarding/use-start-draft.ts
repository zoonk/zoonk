"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useState } from "react";
import { useFollowSavedDraft } from "./entry/use-follow-saved-draft";
import { type useGoalCreation } from "./entry/use-goal-creation";
import { type useSubmitUnderstanding } from "./entry/use-submit-understanding";
import { type GoalError } from "./goal-errors";
import { type OnboardingNavigation } from "./onboarding-actions";
import { type StartState, asksMaterial, toDraftState } from "./start-state";

export function useStartDraft({
  confirmed,
  creation,
  initialDraft,
  navigation,
  setState,
  state,
}: {
  confirmed?: boolean;
  creation: ReturnType<typeof useGoalCreation>;
  initialDraft: OnboardingDraftView | null;
  navigation: OnboardingNavigation;
  setState: React.Dispatch<React.SetStateAction<StartState>>;
  state: StartState;
}) {
  const [declinedFor, setDeclinedFor] = useState<string | null>(null);

  const takeDraft = (draft: OnboardingDraftView) => {
    creation.clearActiveGoalsError(draft);
    setState((current) => toDraftState({ current, declinedFor, draft }));
  };

  const shown = state.kind === "draft" ? state.draft : null;
  const savedDraft = useFollowSavedDraft({ follow: takeDraft, initialDraft, shown });

  const showDraft = (draft: OnboardingDraftView) => {
    navigation.showDraft(draft.id);
    savedDraft.markOwn();
    takeDraft(draft);
  };

  const restoreCard =
    confirmed && state.kind === "draft"
      ? ({ error }: { error: GoalError }) => {
          creation.setError(error);
          setState(state);
        }
      : undefined;

  function clarify(answer: string, send: ReturnType<typeof useSubmitUnderstanding>["send"]) {
    if (state.kind !== "draft") {
      return;
    }

    creation.clearError();
    const { draft, turn } = state;
    const turns = draft.clarifications;

    if (turn !== undefined && turns?.[turn]?.answer === answer) {
      setState({ ...state, turn: turn + 1 < turns.length ? turn + 1 : undefined });
      return;
    }

    void send({ answering: { answer, draftId: draft.id, turn }, goal: draft.prompt, material: {} });
  }

  /** The same words sent again, or read again after a question's answer, aren't asked twice. */
  const declineMaterial = () => {
    if (state.kind === "draft") {
      setDeclinedFor(state.draft.prompt);
      setState({ ...state, withoutMaterial: true });
    }
  };

  const materialOffer = asksMaterial(state) ? declineMaterial : null;

  return { clarify, draft: shown, materialOffer, restoreCard, showDraft };
}
