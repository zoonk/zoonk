"use client";

import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

export const DEFAULT_MINUTES = 20;
const AMOUNTS = [10, DEFAULT_MINUTES, 30];

/** How long a class practices each week, as three numbers to press. */
export function AmountTiles({
  className,
  minutes,
  onPick,
}: {
  /** Each number's ground, by what's behind it. */
  className: string;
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
            "has-aria-checked:bg-primary has-aria-checked:text-primary-foreground has-focus-visible:ring-ring/50 flex h-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl has-focus-visible:ring-[3px]",
            className,
          )}
          key={amount}
        >
          <RadioGroupItem className="sr-only" value={String(amount)} />
          <span className="text-3xl font-semibold tabular-nums">{amount}</span>
          <span className="text-xs font-normal">
            {t({ description: "Under a number of minutes, such as 20.", message: "minutes" })}
          </span>
        </RadioGroupOption>
      ))}
    </RadioGroup>
  );
}
