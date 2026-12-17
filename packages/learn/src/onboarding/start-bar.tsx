"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type OnboardingBar } from "./onboarding-host";
import { type StartState, offersChoice } from "./start-state";

/**
 * Over a goal that was read, "Edit" opens what was read of it and the way back closes it again;
 * over anything else, the way back is the screen's own (`onBack`).
 */
export function useStartBar({
  isCreating,
  onBack,
  setState,
  state,
}: {
  isCreating: boolean;
  onBack: (() => void) | undefined;
  setState: React.Dispatch<React.SetStateAction<StartState>>;
  state: StartState;
}) {
  const t = useExtracted();
  const draft = state.kind === "draft" && offersChoice(state.draft) ? state.draft : null;
  const editing = state.kind === "draft" && Boolean(state.editing);

  const setEditing = (next: boolean) =>
    setState((current) => (current.kind === "draft" ? { ...current, editing: next } : current));

  const closeCard = () => setEditing(false);
  const closesCard = draft !== null && editing;

  const bar: OnboardingBar = {
    backDisabled: isCreating,
    backLabel: closesCard ? undefined : t("What’s your goal?"),
    end: draft && !editing && (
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

  return { bar, closeCard, editing };
}
