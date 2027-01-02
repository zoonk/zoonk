"use client";

import { useDateWords } from "@/components/given/day";
import { type DueIn } from "@zoonk/core/requirements/clocks";
import { getDueForThere } from "@zoonk/core/teams/work/due-for-there";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { CalendarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type When, getDueIn, getProposedDay, getThisFriday, toDueWhen } from "./giving";

const DAYS_IN: readonly number[] = [1, 7, 14, 30, 60, 90];
const FIRST_MONTH = 30;

function useDueInName(): (dueIn: DueIn) => string {
  const t = useExtracted();

  return ({ count, unit }) => {
    if (unit === "months") {
      return t("{count, plural, one {# month} other {# months}}", { count });
    }

    return count === 0
      ? t({
          description: "By when a new person has to do something: the day they start there.",
          message: "The day they start",
        })
      : t("{days, plural, one {# day} other {# days}}", { days: count });
  };
}

type Chip = "afterStart" | "none" | "pickDay" | "twoWeeks" | "week";

function toChip(when: When, { isProposed }: { isProposed: boolean }): Chip {
  switch (when.kind) {
    case "day":
      return isProposed ? "twoWeeks" : "pickDay";
    case "daysIn":
    case "monthsIn":
      return "afterStart";
    case "none":
    case "week":
      return when.kind;
    default:
      return when satisfies never;
  }
}

function useWhenOptions(today: Date) {
  const t = useExtracted();
  const words = useDateWords(today);

  return function toOptions({
    chip,
    when,
    withDaysIn,
    withWeek,
  }: {
    chip: Chip;
    when: When;
    withDaysIn: boolean;
    /** This week has a day left. */
    withWeek: boolean;
  }): { label: React.ReactNode; value: Chip }[] {
    return [
      {
        label: t({
          description: "[no-day] Something with no day to be done by.",
          message: "No date",
        }),
        value: "none" as const,
      },
      ...(withWeek
        ? [
            {
              label: t({ description: "By the end of this week.", message: "This week" }),
              value: "week" as const,
            },
          ]
        : []),
      {
        label: t({
          description: "By when people do a course: two weeks from the day they hear of it.",
          message: "In 2 weeks",
        }),
        value: "twoWeeks" as const,
      },
      ...(withDaysIn
        ? [
            {
              label: t({
                description:
                  "By when a new person has to do something: some days after they start there.",
                message: "After they start",
              }),
              value: "afterStart" as const,
            },
          ]
        : []),
      {
        label:
          chip === "pickDay" && when.kind === "day" ? (
            <>
              <CalendarIcon aria-hidden="true" />
              {words(when.day)}
            </>
          ) : (
            t({
              description: "Opens a calendar to say by when people do a course.",
              message: "Pick a day",
            })
          ),
        value: "pickDay" as const,
      },
    ];
  };
}

function WhenSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-5 w-16" />
      <Skeleton className="h-11 w-full rounded-lg" />
    </div>
  );
}

export function GiveWhen({
  isKnown = true,
  lawDueIn,
  onChange,
  there = 0,
  today,
  toldOn = today,
  when,
  withDaysIn,
}: {
  /** False while the day it proposes is worked out. */
  isKnown?: boolean;
  /** So long as a law gives somebody new. 0 days is before they start. */
  lawDueIn: DueIn | null;
  onChange: (when: When) => void;
  /** Of whoever gets it, how many are there already. */
  there?: number;
  today: Date;
  /** The day they hear of it. Nothing is due before. */
  toldOn?: Date;
  when: When;
  withDaysIn: boolean;
}) {
  const t = useExtracted();
  const nameOf = useDueInName();
  const toOptions = useWhenOptions(today);
  const words = useDateWords(today);
  const [isPicking, setIsPicking] = useState(false);

  if (!isKnown) {
    return <WhenSkeleton />;
  }

  const label = t({
    description: "Label over the day something has to be done.",
    message: "By when",
  });

  const thisFriday = getThisFriday({ today, toldOn });
  const proposed = getProposedDay(toldOn);
  const dueIn = getDueIn(when);

  const choices = new Map(
    [
      ...(lawDueIn ? [lawDueIn] : []),
      ...DAYS_IN.map((count): DueIn => ({ count, unit: "days" })),
    ].map((one) => [JSON.stringify(one), one]),
  );

  const isProposed = when.kind === "day" && when.day === proposed && !isPicking;
  const chip = toChip(when, { isProposed });

  const pick = (pressed: Chip) => {
    const picked: Record<Chip, When> = {
      afterStart: toDueWhen(lawDueIn ?? { count: FIRST_MONTH, unit: "days" }),
      none: { kind: "none" },
      pickDay: { day: when.kind === "day" ? when.day : proposed, kind: "day" },
      twoWeeks: { day: proposed, kind: "day" },
      week: { day: thisFriday ?? proposed, kind: "week" },
    };

    onChange(picked[pressed]);
    setIsPicking(pressed === "pickDay");
  };

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-2.5 text-sm font-medium">{label}</legend>
      <RadioChips
        label={label}
        onPick={pick}
        options={toOptions({ chip, when, withDaysIn, withWeek: thisFriday !== null })}
        value={chip}
      />
      {when.kind === "day" && isPicking && (
        <Input
          aria-label={label}
          className="w-44"
          min={toIsoDay(toldOn)}
          onChange={(event) =>
            event.target.value && onChange({ day: event.target.value, kind: "day" })
          }
          type="date"
          value={when.day}
        />
      )}
      {dueIn && (
        <NativeSelect
          aria-label={label}
          onChange={(event) => {
            const picked = choices.get(event.target.value);

            if (picked) {
              onChange(toDueWhen(picked));
            }
          }}
          value={JSON.stringify(dueIn)}
        >
          {[...choices].map(([value, choice]) => (
            <NativeSelectOption key={value} value={value}>
              {nameOf(choice)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      {dueIn && there > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under “The day they start”, for the people who started long ago and get the same course now. {day} is a date, such as Monday, January 4.",
            message:
              "{count, plural, one {# person is here already, and has until {day}} other {# people are here already, and have until {day}}}",
            values: { count: there, day: words(toIsoDay(getDueForThere({ dueIn, toldOn }))) },
          })}
        </p>
      )}
    </fieldset>
  );
}
