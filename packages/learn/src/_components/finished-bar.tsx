"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type AreaPracticeOutcome, usePracticeRun } from "../_utils/use-practice-run";
import { DETAIL_PRIMARY_CLASS } from "./detail-page";
import { EnterButton, EnterLink } from "./enter-button";
import { PracticeOutcomeMessage } from "./practice-outcome-message";

/**
 * A finished chapter's or unit's way on: the plan's next one as the main action, practice beside
 * it. At the plan's last one, practice is the main action. The buddy (`ask`) sits after it.
 */
export function FinishedBar({
  ask,
  next,
  nothingToPractice,
  onPractice,
}: {
  ask?: React.ReactNode;
  next: { href: string; label: string } | null;
  nothingToPractice: string;
  onPractice: () => Promise<AreaPracticeOutcome>;
}) {
  const t = useExtracted();
  const { isPending, outcome, practice } = usePracticeRun(onPractice);

  return (
    <BottomBar
      note={
        outcome &&
        outcome !== "started" && (
          <PracticeOutcomeMessage nothingToPractice={nothingToPractice} outcome={outcome} />
        )
      }
    >
      <BottomBarActions
        ask={ask}
        secondary={
          next && (
            <Button
              busy={isPending}
              className="min-w-0 flex-none px-5"
              onClick={practice}
              size="lg"
              variant="outline"
            >
              {t({
                description: "[action] Starts practice after a completed learning item.",
                id: "practiceButton",
                message: "Practice",
              })}
            </Button>
          )
        }
      >
        {next ? (
          <EnterLink className={DETAIL_PRIMARY_CLASS} href={next.href} size="lg">
            {next.label}
          </EnterLink>
        ) : (
          <EnterButton
            busy={isPending}
            className={DETAIL_PRIMARY_CLASS}
            onClick={practice}
            size="lg"
          >
            {t({
              description: "[action] Starts practice after a completed learning item.",
              id: "practiceButton",
              message: "Practice",
            })}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
