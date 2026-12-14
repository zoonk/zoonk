"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { EnterButton } from "../_components/enter-button";
import { ChangeSaveError } from "../_components/save-error";
import { type GoalStatusOutcome } from "./goal-actions";

function useGoalLimitText() {
  const t = useExtracted();
  return t("That's as many goals as you can study at once. Pause another goal to resume this one.");
}

function ResumeError({ outcome }: { outcome: Exclude<GoalStatusOutcome, "saved"> }) {
  const limitText = useGoalLimitText();

  if (outcome !== "limitReached") {
    return <ChangeSaveError />;
  }

  return (
    <p className="text-destructive-text text-sm" role="alert">
      {limitText}
    </p>
  );
}

export function ResumeGoalBar({
  activeGoals,
  children,
  limited,
  onResume,
}: {
  activeGoals: React.ReactNode;
  limited?: boolean;
  children?: React.ReactNode;
  onResume: () => Promise<GoalStatusOutcome | null>;
}) {
  const t = useExtracted();
  const [outcome, setOutcome] = useState<GoalStatusOutcome | null>(null);
  const [isPending, startTransition] = useTransition();

  const resume = () => {
    startTransition(async () => {
      setOutcome(await onResume().catch((): GoalStatusOutcome => "failed"));
    });
  };

  const failure = limited ? "limitReached" : outcome;

  return (
    <BottomBar note={failure !== null && failure !== "saved" && <ResumeError outcome={failure} />}>
      <BottomBarActions>
        {failure !== "limitReached" && children}
        {failure === "limitReached" ? (
          activeGoals
        ) : (
          <EnterButton busy={isPending} disabled={outcome === "saved"} onClick={resume}>
            {t("Resume")}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
