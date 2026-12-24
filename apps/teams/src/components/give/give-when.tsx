"use client";

import { useDateWords } from "@/components/given/day";
import { toIsoDay } from "@/lib/days";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { CalendarIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type When, getFridays } from "./giving";

/** Days after each person starts there, for something whoever joins gets. */
const DAYS_IN: readonly number[] = [7, 30];

function WhenChip({
  checked,
  children,
  icon: Icon,
  name,
  onPick,
}: {
  checked: boolean;
  children: React.ReactNode;
  icon?: LucideIcon;
  name: string;
  onPick: () => void;
}) {
  return (
    <label
      className={cn(
        "border-input has-focus-visible:ring-ring/50 flex h-11 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm font-medium whitespace-nowrap transition-colors has-focus-visible:ring-[3px]",
        checked && "border-foreground bg-muted ring-foreground ring-1 ring-inset",
      )}
    >
      <input checked={checked} className="sr-only" name={name} onChange={onPick} type="radio" />
      {Icon && <Icon aria-hidden="true" className="text-muted-foreground size-4" />}
      {children}
    </label>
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
  const name = useId();
  const fridays = getFridays(today);

  const daysIn = [...new Set([...DAYS_IN, ...(lawDays === null ? [] : [lawDays])])].toSorted(
    (a, b) => a - b,
  );

  const day = when.kind === "day" ? when.day : fridays.next;

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-2.5 text-sm font-medium">
        {t({ description: "Label over the day something has to be done.", message: "By when" })}
      </legend>
      <div className="flex flex-wrap gap-2">
        {fridays.this && (
          <WhenChip
            checked={when.kind === "week"}
            name={name}
            onPick={() => onChange({ day: fridays.this ?? day, kind: "week" })}
          >
            {t({ description: "By the end of this week.", message: "This week" })}
          </WhenChip>
        )}
        <WhenChip
          checked={when.kind === "day"}
          icon={CalendarIcon}
          name={name}
          onPick={() => onChange({ day, kind: "day" })}
        >
          {words(day)}
        </WhenChip>
        {withDaysIn &&
          daysIn.map((days) => (
            <WhenChip
              checked={when.kind === "daysIn" && when.days === days}
              key={days}
              name={name}
              onPick={() => onChange({ days, kind: "daysIn" })}
            >
              {days === 0
                ? t({
                    description:
                      "By when a new person has to do something: the day they start there.",
                    message: "The day they start",
                  })
                : t({
                    description:
                      "By when a new person has to do something: so many days after they start there.",
                    message: "{days, number} days after they start",
                    values: { days },
                  })}
            </WhenChip>
          ))}
        <WhenChip
          checked={when.kind === "none"}
          name={name}
          onPick={() => onChange({ kind: "none" })}
        >
          {t({ description: "Something with no day to be done by.", message: "No date" })}
        </WhenChip>
      </div>
      {when.kind === "day" && (
        <Input
          aria-label={t({
            description: "Label over the day something has to be done.",
            message: "By when",
          })}
          className="w-44"
          min={toIsoDay(today)}
          onChange={(event) =>
            event.target.value && onChange({ day: event.target.value, kind: "day" })
          }
          type="date"
          value={when.day}
        />
      )}
    </fieldset>
  );
}
