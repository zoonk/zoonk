"use client";

import { useId } from "react";
import { PageSectionTitle } from "../_components/page";
import { AimChoices } from "../language-aim/aim-picker";
import { useAimWords } from "../language-aim/use-aim-words";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

/** Only a tap, a number key or Enter applies an aim: the arrow keys move without re-planning. */
export function PlanAim() {
  const labelId = useId();
  const words = useAimWords();
  const { plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const languageAim = plan.languageAim;
  const choice = useTappedChoice(languageAim?.aim ?? null);

  if (!languageAim || languageAim.choices.length === 0) {
    return null;
  }

  const title = words.title(languageAim.targetLanguage);

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <PageSectionTitle id={labelId}>{title}</PageSectionTitle>

      <AimChoices
        label={title}
        numberKeys={false}
        onPick={(aim) => {
          if (aim !== languageAim.aim) {
            void change([{ aim, kind: "setAim" }], choice.pick(aim));
          }
        }}
        options={languageAim.choices.map((item) => ({
          aim: item.aim,
          name: item.aim === languageAim.aim ? (languageAim.label ?? undefined) : undefined,
        }))}
        pending={isPending}
        value={choice.shown}
      />
    </section>
  );
}
