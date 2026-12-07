"use client";

import { type LearnerPlanOperation } from "@zoonk/core/plans/plan-contract";
import { useEffect, useEffectEvent } from "react";
import { useChoiceEnds } from "../language-aim/use-aim-ends";
import { usePlanScreen } from "./plan-context";
import { usePreviewBase } from "./use-plan-preview";

export function usePlanChoiceEnds<Choice extends string>({
  choices,
  operation,
}: {
  choices: readonly Choice[];
  operation: (choice: Choice) => LearnerPlanOperation;
}) {
  const { actions } = usePlanScreen();
  const base = usePreviewBase();

  const { ask, ends } = useChoiceEnds<Choice>(async (choice) => {
    const preview = await actions.preview([operation(choice)]);

    return preview
      ? {
          endDate: preview.finishDate,
          finishReason: preview.finishReason,
          precision: preview.precision,
        }
      : null;
  });

  const askAll = useEffectEvent((revision: object) => {
    if (revision === base && choices.length > 0) {
      ask(choices);
    }
  });

  useEffect(() => {
    askAll(base);
  }, [base]);

  return ends;
}
