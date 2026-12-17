"use client";

import { useExtracted } from "next-intl";
import { QuestionSecondAction } from "../_components/question-actions";

export function PracticeInstead({
  action,
  disabled,
}: {
  action: { isPending: boolean; run: () => void };
  disabled: boolean;
}) {
  const t = useExtracted();

  return (
    <QuestionSecondAction
      busy={action.isPending}
      disabled={disabled}
      focusableWhenDisabled
      onClick={action.run}
    >
      {t({
        description:
          "A button beside Start on a unit's call: starts the unit's practice in the call's place.",
        message: "Practice instead",
      })}
    </QuestionSecondAction>
  );
}
