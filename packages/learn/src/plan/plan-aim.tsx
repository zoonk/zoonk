"use client";

import { useId } from "react";
import { AimChoices } from "../language-aim/aim-picker";
import { useAimWords } from "../language-aim/use-aim-words";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { usePlanChoiceEnds } from "./use-plan-choice-ends";
import { useTappedChoice } from "./use-tapped-choice";

/** Only a tap, a number key or Enter applies an aim: the arrow keys move without re-planning. */
export function PlanAim() {
  const labelId = useId();
  const words = useAimWords();
  const { plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const languageAim = plan.languageAim;
  const choice = useTappedChoice(languageAim?.aim ?? null);

  const ends = usePlanChoiceEnds({
    // A half band's own date isn't any choice's: previewing its band would plan another target.
    choices:
      languageAim?.choices.flatMap((item) =>
        item.aim === languageAim.aim && languageAim.label !== languageAim.aim ? [] : [item.aim],
      ) ?? [],
    operation: (aim) => ({ aim, kind: "setAim" }),
  });

  if (!languageAim || languageAim.choices.length === 0) {
    return null;
  }

  const title = words.title(languageAim.targetLanguage);

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium" id={labelId}>
        {title}
      </h3>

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
          detail: words.around(ends[item.aim] ?? null),
          name: item.aim === languageAim.aim ? (languageAim.label ?? undefined) : undefined,
        }))}
        pending={isPending}
        value={choice.shown}
      />
    </section>
  );
}
