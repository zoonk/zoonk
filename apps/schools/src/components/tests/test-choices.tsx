"use client";

import { ItemLine } from "@zoonk/learn/questions/item-text";
import { useTrueFalseLabels } from "@zoonk/learn/questions/use-true-false-labels";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Choice = { isRight: boolean; text: string | null };

/** What a choice says. True and false are the app's own words. */
export function useChoiceText(): (choice: { place: number; text: string | null }) => string {
  const { answerLabel } = useTrueFalseLabels("trueFalse");
  return ({ place, text }) => text ?? answerLabel(place === 0);
}

/** A question's answers as its teacher sees them, the right one marked. */
export function TestChoices({
  choices,
  language,
}: {
  choices: readonly Choice[];
  language: string;
}) {
  const t = useExtracted();
  const choiceText = useChoiceText();

  return (
    <ul className="flex flex-col gap-1.5" lang={language}>
      {choices.map(({ isRight, text }, place) => (
        <li
          className={cn(
            "flex items-start gap-2 text-sm leading-6",
            isRight ? "font-medium" : "text-muted-foreground",
          )}
          key={choiceText({ place, text })}
        >
          <span className="flex size-6 shrink-0 items-center justify-center">
            {isRight && (
              <CheckIcon aria-label={t("Right")} className="text-success size-4" role="img" />
            )}
          </span>
          <span className="min-w-0 wrap-anywhere">
            <ItemLine locale={language} text={choiceText({ place, text })} />
          </span>
        </li>
      ))}
    </ul>
  );
}
