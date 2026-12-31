"use client";

import { useId } from "react";
import { PageSection, PageSectionTitle } from "../_components/page";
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
    <PageSection aria-labelledby={labelId}>
      <PageSectionTitle id={labelId}>{words.title}</PageSectionTitle>

      <LanguageFocusChoices
        callsRequirePlus={plan.access.callsRequirePlus ?? false}
        numberKeys={false}
        onPick={(next) => {
          if (next !== focus) {
            change([{ focus: next, kind: "setLanguageFocus" }], choice.pick(next));
          }
        }}
        pending={isPending}
        value={choice.shown}
      />
    </PageSection>
  );
}
