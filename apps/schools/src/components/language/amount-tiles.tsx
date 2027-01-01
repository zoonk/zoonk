"use client";

import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

export const DEFAULT_MINUTES = 20;
const AMOUNTS = [10, DEFAULT_MINUTES, 30];

export function hasTile(minutes: number): boolean {
  return AMOUNTS.includes(minutes);
}

const TILE_CLASS =
  "focus-visible:ring-ring/50 flex h-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl outline-none focus-visible:ring-[3px]";

function Amount({ amount }: { amount: number }) {
  const t = useExtracted();

  return (
    <>
      <span className="text-3xl font-semibold tabular-nums">{amount}</span>
      <span className="text-xs font-normal">
        {t({ description: "Under a number of minutes, such as 20.", message: "minutes" })}
      </span>
    </>
  );
}

/** On a phone a cover's words are on the page itself, where the cover's own plain button would have no edge. */
const ANSWER_CLASS =
  "bg-muted hover:bg-muted/70 @min-[32rem]/cover:bg-background @min-[32rem]/cover:hover:bg-background/70 press disabled:opacity-50";

/** How long a class practices each week, where pressing a number is the answer. */
export function AmountAnswers({
  disabled,
  onAnswer,
}: {
  disabled: boolean;
  onAnswer: (minutes: number) => void;
}) {
  return (
    <div className="grid w-full max-w-sm grid-cols-3 gap-2">
      {AMOUNTS.map((amount) => (
        <button
          className={cn(TILE_CLASS, ANSWER_CLASS)}
          disabled={disabled}
          key={amount}
          onClick={() => onAnswer(amount)}
          type="button"
        >
          <Amount amount={amount} />
        </button>
      ))}
    </div>
  );
}

/** The same numbers in a sheet that saves them with the rest. */
export function AmountTiles({
  minutes,
  onPick,
}: {
  minutes: number;
  onPick: (minutes: number) => void;
}) {
  const t = useExtracted();

  return (
    <RadioGroup
      aria-label={t("Minutes a week")}
      className="grid max-w-sm grid-cols-3 gap-2"
      onValueChange={(picked) => onPick(Number(picked))}
      value={String(minutes)}
    >
      {AMOUNTS.map((amount) => (
        <RadioGroupOption
          className={cn(
            TILE_CLASS,
            "bg-muted hover:bg-muted/70 has-aria-checked:bg-primary has-aria-checked:text-primary-foreground has-focus-visible:ring-ring/50 has-focus-visible:ring-[3px]",
          )}
          key={amount}
        >
          <RadioGroupItem className="sr-only" value={String(amount)} />
          <Amount amount={amount} />
        </RadioGroupOption>
      ))}
    </RadioGroup>
  );
}
