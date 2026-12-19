"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type OnboardingBar } from "./onboarding-host";
import { type StartState, offersChoice } from "./start-state";

/** A first goal's buddy comes before its overview, unless the learner picked one already. */
function useDraftBuddy({ buddyPicked, state }: { buddyPicked: boolean; state: StartState }) {
  const [pickedHere, setPickedHere] = useState(false);
  const draft = state.kind === "draft" ? state.draft : null;
  const kept = buddyPicked || pickedHere;
  const choosingBuddy = draft?.status === "understood" && Boolean(draft.guide?.firstGoal) && !kept;

  return { buddyPick: { keep: () => setPickedHere(true), kept }, choosingBuddy };
}

export function useStartBar({
  buddyPicked,
  isCreating,
  onBack,
  setState,
  state,
}: {
  buddyPicked: boolean;
  isCreating: boolean;
  onBack: (() => void) | undefined;
  setState: React.Dispatch<React.SetStateAction<StartState>>;
  state: StartState;
}) {
  const t = useExtracted();
  const { buddyPick, choosingBuddy } = useDraftBuddy({ buddyPicked, state });
  const draft = state.kind === "draft" && offersChoice(state.draft) ? state.draft : null;
  const editing = state.kind === "draft" && Boolean(state.editing);

  const setEditing = (next: boolean) =>
    setState((current) => (current.kind === "draft" ? { ...current, editing: next } : current));

  const closeCard = () => setEditing(false);
  const closesCard = draft !== null && editing;

  const bar: OnboardingBar = {
    backDisabled: isCreating,
    backLabel: closesCard ? undefined : t("What do you want to learn?"),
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
    onBack: closesCard ? closeCard : onBack,
  };

  return { bar, buddyPick, closeCard, editing };
}
