"use client";

import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { placeKeepingFocus } from "./_utils/word-bank-focus";
import { WORD_BANK_AT_BOTTOM_CLASS } from "./step-layouts";
import { WordBankOptionButton } from "./word-bank-option-content";

type WordBankTile = { isUsed: boolean; key: string; option: WordBankOption };

export function WordBank<Tile extends WordBankTile>({
  disabled,
  fillsAnswer,
  onPlace,
  tiles,
}: {
  disabled: boolean;
  /** The next word placed completes the answer, so a keyboard's focus moves on to Check. */
  fillsAnswer: boolean;
  onPlace: (tile: Tile) => void;
  tiles: Tile[];
}) {
  const t = useExtracted();
  const { onPick } = useAnswerFeel();

  return (
    <div
      aria-label={t("Word bank")}
      className={cn("flex flex-wrap gap-2", WORD_BANK_AT_BOTTOM_CLASS)}
      data-slot="word-bank"
      role="group"
    >
      {tiles.map((tile) => (
        <WordBankOptionButton
          disabled={disabled}
          isSelected={tile.isUsed}
          key={tile.key}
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
          option={tile.option}
        />
      ))}
    </div>
  );
}
