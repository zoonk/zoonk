"use client";

import { useId } from "react";
import { PageSectionTitle } from "../_components/page";
import { LanguageFocusChoices } from "../language-aim/language-focus";
import { useLanguageFocusWords } from "../language-aim/language-focus-words";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

export function PlanLanguageFocus() {
  const labelId = useId();
  const words = useLanguageFocusWords();
  const { plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const focus = plan.languageFocus ?? null;
  const choice = useTappedChoice(focus);

  if (!focus) {
    return null;
  }

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <PageSectionTitle id={labelId}>{words.title}</PageSectionTitle>

      <LanguageFocusChoices
        callsRequirePlus={plan.access.callsRequirePlus ?? false}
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
