"use client";

import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { getTextDirection } from "./_utils/text-direction";
import { placeKeepingFocus } from "./_utils/word-bank-focus";
import { WORD_BANK_AT_BOTTOM_CLASS } from "./step-layouts";
import { WordBankOptionButton } from "./word-bank-option-content";

export type PlacedWord = WordBankOption & { id: string };

function bankWords(options: WordBankOption[]): PlacedWord[] {
  return options.map((option, index) => ({ ...option, id: `bank-${index}` }));
}

export function restoreWords({
  words,
  options,
}: {
  words: string[];
  options: WordBankOption[];
}): PlacedWord[] {
  const available = bankWords(options);
  const placed: PlacedWord[] = [];

  for (const [index, word] of words.entries()) {
    const slot = available.findIndex((option) => option.word === word);
    const tile = slot === -1 ? undefined : available.splice(slot, 1)[0];

    placed.push(
      tile ?? { audioUrl: null, id: `saved-${index}`, romanization: null, translation: null, word },
    );
  }

  return placed;
}

export function WordBank({
  disabled,
  fillsAnswer,
  language,
  onPlace,
  options,
  placed,
}: {
  disabled: boolean;
  /** The next word placed completes the answer, so a keyboard's focus moves on to Check. */
  fillsAnswer: boolean;
  /** The tiles' own language, so they flow the way it's read. */
  language?: string;
  onPlace: (tile: PlacedWord) => void;
  options: WordBankOption[];
  placed: (PlacedWord | null)[];
}) {
  const t = useExtracted();
  const { onPick } = useAnswerFeel();
  const used = new Set(placed.map((tile) => tile?.id));

  return (
    <div
      aria-label={t("Word bank")}
      className={cn("flex flex-wrap gap-2", WORD_BANK_AT_BOTTOM_CLASS)}
      data-slot="word-bank"
      dir={language && getTextDirection(language)}
      lang={language}
      role="group"
    >
      {bankWords(options).map((tile) => (
        <WordBankOptionButton
          disabled={disabled}
          isSelected={used.has(tile.id)}
          key={tile.id}
          onToggle={(event) =>
            placeKeepingFocus({
              event,
              fillsAnswer,
              place: () => {
                onPick();
                onPlace(tile);
              },
            })
          }
          option={tile}
        />
      ))}
    </div>
  );
}
