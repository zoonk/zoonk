"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type OnboardingBar } from "./onboarding-host";
import { type StartState, asksMaterial, offersChoice } from "./start-state";

/** A first goal's buddy comes before its overview, unless the learner picked one already. */
function useDraftBuddy({ buddyPicked, state }: { buddyPicked: boolean; state: StartState }) {
  const [pickedHere, setPickedHere] = useState(false);
  const draft = state.kind === "draft" ? state.draft : null;
  const kept = buddyPicked || pickedHere;
  const choosingBuddy = draft?.status === "understood" && Boolean(draft.guide?.firstGoal) && !kept;

  return { buddyPick: { keep: () => setPickedHere(true), kept }, choosingBuddy };
}

function previousAnswer(state: StartState) {
  const history =
    state.kind === "draft" &&
    !state.draft.goalId &&
    (state.draft.status === "understood" || state.draft.status === "understanding")
      ? state.draft.clarifications
      : undefined;

  const previous = (state.kind === "draft" ? state.turn : undefined) ?? history?.length ?? 0;
  const backQuestion = history?.[previous - 1];

  return { backQuestion, previous };
}

export function useStartBar({
  buddyPicked,
  creation: { clearError, isCreating },
  onBack,
  setState,
  state,
}: {
  buddyPicked: boolean;
  /** `isCreating`: a goal or an answer on its way, which Back waits for. */
  creation: { clearError: () => void; isCreating: boolean };
  onBack: (() => void) | undefined;
  setState: React.Dispatch<React.SetStateAction<StartState>>;
  state: StartState;
}) {
  const t = useExtracted();
  const { buddyPick, choosingBuddy } = useDraftBuddy({ buddyPicked, state });

  const draft =
    state.kind === "draft" &&
    state.turn === undefined &&
    offersChoice(state.draft) &&
    !asksMaterial(state)
      ? state.draft
      : null;

  const { backQuestion, previous } = previousAnswer(state);

  const back = backQuestion
    ? () => {
        clearError();

        setState((current) =>
          current.kind === "draft" ? { ...current, editing: false, turn: previous - 1 } : current,
        );
      }
    : onBack;

  const editing = state.kind === "draft" && Boolean(state.editing);

  const setEditing = (next: boolean) =>
    setState((current) => (current.kind === "draft" ? { ...current, editing: next } : current));

  const closeCard = () => setEditing(false);
  const closesCard = draft !== null && editing;

  const bar: OnboardingBar = {
    backDisabled: isCreating,
    backLabel: closesCard ? undefined : backQuestion?.question || t("What do you want to learn?"),
    // The buddy's step has nothing of the goal to edit.
    end: draft && !editing && !choosingBuddy && (
      <Button
        disabled={isCreating}
        edge="end"
        onClick={() => setEditing(true)}
        size="bar"
        variant="ghost"
      >
        {t("Edit")}
      </Button>
    ),
    onBack: closesCard ? closeCard : back,
  };

  return { bar, buddyPick, closeCard, editing };
}
