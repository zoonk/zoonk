"use client";

import { useDateWords } from "@/components/given/day";
import { toIsoDay } from "@/lib/days";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { cn } from "@zoonk/ui/lib/utils";
import { CalendarIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type When, getFridays } from "./giving";

/** Days after each person starts there, for something whoever joins gets. */
const DAYS_IN: readonly number[] = [1, 7, 14, 30, 60, 90];
const FIRST_MONTH = 30;

function WhenChip({
  checked,
  children,
  icon: Icon,
  onPick,
}: {
  checked: boolean;
  children: React.ReactNode;
  icon?: LucideIcon;
  onPick: () => void;
}) {
  return (
    <button
      aria-pressed={checked}
      className={cn(
        "border-input focus-visible:ring-ring/50 flex h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px]",
        checked && "border-foreground bg-muted ring-foreground ring-1 ring-inset",
      )}
      onClick={onPick}
      type="button"
    >
      {Icon && <Icon aria-hidden="true" className="text-muted-foreground size-4" />}
      {children}
    </button>
  );
}

/** By when. A day for everybody, days after each one starts, or none. */
export function GiveWhen({
  lawDays,
  onChange,
  today,
  when,
  withDaysIn,
}: {
  /** So many days as a law gives somebody new. 0 is before they start. */
  lawDays: number | null;
  onChange: (when: When) => void;
  today: Date;
  when: When;
  /** Whoever joins later gets it too, so its day can follow each person's first. */
  withDaysIn: boolean;
}) {
  const t = useExtracted();
  const words = useDateWords(today);
  const [isPicking, setIsPicking] = useState(false);

  const label = t({
    description: "Label over the day something has to be done.",
    message: "By when",
  });

  const fridays = getFridays(today);

  const daysIn = [...new Set([...DAYS_IN, ...(lawDays === null ? [] : [lawDays])])].toSorted(
    (a, b) => a - b,
  );

  const day = when.kind === "day" ? when.day : fridays.next;

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-2.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {fridays.this && (
          <WhenChip
            checked={when.kind === "week"}
            onPick={() => onChange({ day: fridays.this ?? day, kind: "week" })}
          >
            {t({ description: "By the end of this week.", message: "This week" })}
          </WhenChip>
        )}
        <WhenChip
          checked={when.kind === "day"}
          icon={CalendarIcon}
          onPick={() => {
            onChange({ day, kind: "day" });
            setIsPicking(true);
          }}
        >
          {words(day)}
        </WhenChip>
        {withDaysIn && (
          <WhenChip
            checked={when.kind === "daysIn"}
            onPick={() => onChange({ days: lawDays ?? FIRST_MONTH, kind: "daysIn" })}
          >
            {t({
              description:
                "By when a new person has to do something: some days after they start there.",
              message: "After they start",
            })}
          </WhenChip>
        )}
        <WhenChip checked={when.kind === "none"} onPick={() => onChange({ kind: "none" })}>
          {t({ description: "Something with no day to be done by.", message: "No date" })}
        </WhenChip>
      </div>
      {when.kind === "day" && isPicking && (
        <Input
          aria-label={label}
          autoFocus
          className="w-44"
          min={toIsoDay(today)}
          onChange={(event) =>
            event.target.value && onChange({ day: event.target.value, kind: "day" })
          }
          type="date"
          value={when.day}
        />
      )}
      {when.kind === "daysIn" && (
        <NativeSelect
          aria-label={label}
          onChange={(event) => onChange({ days: Number(event.target.value), kind: "daysIn" })}
          value={String(when.days)}
        >
          {daysIn.map((days) => (
            <NativeSelectOption key={days} value={String(days)}>
              {days === 0
                ? t({
                    description:
                      "By when a new person has to do something: the day they start there.",
                    message: "The day they start",
                  })
                : t("{days, plural, one {# day} other {# days}}", { days })}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </fieldset>
  );
}
