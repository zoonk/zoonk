"use client";

import { Toggle } from "@zoonk/ui/components/toggle";
import { useFormatWeekday } from "../_utils/iso-date";

/** The week's seven days in a row across the width they're given. */
export function WeekdayGrid({ children }: { children: React.ReactNode }) {
  return <div className="flex max-w-sm justify-between gap-1">{children}</div>;
}

/**
 * A day as a round toggle under its first letter: a study day filled, a day off a dashed ring, so
 * the week reads at a glance. Its name in full is what a screen reader says. Where seven don't fit
 * at full size, each shrinks and stays round, so the week keeps one row.
 */
export function WeekdayToggle({
  weekday,
  ...props
}: Omit<
  React.ComponentProps<typeof Toggle>,
  "aria-label" | "children" | "className" | "variant"
> & { weekday: number }) {
  const formatWeekday = useFormatWeekday();

  return (
    <Toggle
      aria-label={formatWeekday(weekday)}
      className="border-input text-muted-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground/90 data-[held=checked]:border-foreground data-[held=checked]:bg-foreground data-[held=checked]:text-background aspect-square h-auto w-10 min-w-0 shrink rounded-full border border-dashed px-0 capitalize aria-pressed:border-solid data-[held=checked]:border-solid"
      {...props}
    >
      <span aria-hidden="true" data-slot="weekday-label">
        {formatWeekday(weekday, "narrow")}
      </span>
    </Toggle>
  );
}
