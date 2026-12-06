"use client";

import { LANGUAGE_FOCUSES, type LanguageFocus } from "@zoonk/core/language/aims/language-focus";
import { useEffect, useEffectEvent, useId } from "react";
import { LanguageFocusChoices, useLanguageFocusWords } from "../language-aim/language-focus";
import { useChoiceEnds } from "../language-aim/use-aim-ends";
import { useAimWords } from "../language-aim/use-aim-words";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { usePreviewBase } from "./use-plan-preview";
import { useTappedChoice } from "./use-tapped-choice";

/**
 * When the plan would end with each focus, read by previewing its change as the aims are. Asked as
 * the editor opens and after each change, never on loading the page: each one plans the goal again.
 */
function useFocusEnds() {
  const { actions, plan } = usePlanScreen();
  const base = usePreviewBase();

  const { ask, ends } = useChoiceEnds<LanguageFocus>(async (focus) => {
    const preview = await actions.preview([{ focus, kind: "setLanguageFocus" }]);

    return preview
      ? {
          endDate: preview.finishDate,
          finishReason: preview.finishReason,
          precision: preview.precision,
        }
      : null;
  });

  const askAll = useEffectEvent((revision: object) => {
    if (revision === base && plan.languageFocus) {
      ask(LANGUAGE_FOCUSES);
    }
  });

  useEffect(() => {
    askAll(base);
  }, [base]);

  return ends;
}

/**
 * Each choice's end date shows only when the two differ: the same month under both says nothing a
 * learner can choose by.
 */
function useFocusDates(): Partial<Record<LanguageFocus, string>> {
  const words = useAimWords();
  const ends = useFocusEnds();
  const conversation = words.around(ends.conversation ?? null);
  const balanced = words.around(ends.balanced ?? null);

  return conversation && balanced && conversation !== balanced ? { balanced, conversation } : {};
}

/** Only a tap, a number key or Enter applies a focus: the arrow keys move without re-planning. */
export function PlanLanguageFocus() {
  const labelId = useId();
  const words = useLanguageFocusWords();
  const { plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const focus = plan.languageFocus ?? null;
  const choice = useTappedChoice(focus);
  const dates = useFocusDates();

  if (!focus) {
    return null;
  }

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium" id={labelId}>
        {words.title}
      </h3>

      <LanguageFocusChoices
        callsRequirePlus={plan.access.callsRequirePlus ?? false}
        details={dates}
        numberKeys={false}
        onPick={(next) => {
          if (next !== focus) {
            void change([{ focus: next, kind: "setLanguageFocus" }], choice.pick(next));
          }
        }}
        pending={isPending}
        value={choice.shown}
      />
    </section>
  );
}
