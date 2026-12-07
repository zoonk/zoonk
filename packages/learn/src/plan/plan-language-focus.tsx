"use client";

import { LANGUAGE_FOCUSES, type LanguageFocus } from "@zoonk/utils/language-focus";
import { useId } from "react";
import { LanguageFocusChoices } from "../language-aim/language-focus";
import { useLanguageFocusWords } from "../language-aim/language-focus-words";
import { useAimWords } from "../language-aim/use-aim-words";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { usePlanChoiceEnds } from "./use-plan-choice-ends";
import { useTappedChoice } from "./use-tapped-choice";

function useFocusDates(): Partial<Record<LanguageFocus, string>> {
  const words = useAimWords();
  const { plan } = usePlanScreen();

  const ends = usePlanChoiceEnds({
    choices: plan.languageFocus ? LANGUAGE_FOCUSES : [],
    operation: (focus) => ({ focus, kind: "setLanguageFocus" }),
  });

  const conversation = words.around(ends.conversation ?? null);
  const balanced = words.around(ends.balanced ?? null);

  return conversation && balanced && conversation !== balanced ? { balanced, conversation } : {};
}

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
