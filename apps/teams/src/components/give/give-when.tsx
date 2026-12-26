"use client";

import { useDateWords } from "@/components/given/day";
import { getDueForThere } from "@zoonk/core/teams/work/due-for-there";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { CalendarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type When, getProposedDay, getThisFriday } from "./giving";

const DAYS_IN: readonly number[] = [1, 7, 14, 30, 60, 90];
const FIRST_MONTH = 30;

export function GiveWhen({
  lawDays,
  onChange,
  there = 0,
  today,
  toldOn = today,
  when,
  withDaysIn,
}: {
  /** So many days as a law gives somebody new. 0 is before they start. */
  lawDays: number | null;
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
  const words = useDateWords(today);
  const [isPicking, setIsPicking] = useState(false);

  const label = t({
    description: "Label over the day something has to be done.",
    message: "By when",
  });

  const thisFriday = getThisFriday({ today, toldOn });

  const daysIn = [...new Set([...DAYS_IN, ...(lawDays === null ? [] : [lawDays])])].toSorted(
    (a, b) => a - b,
  );

  const day = when.kind === "day" ? when.day : getProposedDay(toldOn);

  const pick = (kind: When["kind"]) => {
    const picked: Record<When["kind"], When> = {
      day: { day, kind: "day" },
      daysIn: { days: lawDays ?? FIRST_MONTH, kind: "daysIn" },
      none: { kind: "none" },
      week: { day: thisFriday ?? day, kind: "week" },
    };

    onChange(picked[kind]);
    setIsPicking(kind === "day");
  };

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-2.5 text-sm font-medium">{label}</legend>
      <RadioChips
        label={label}
        onPick={pick}
        options={[
          ...(thisFriday
            ? [
                {
                  label: t({ description: "By the end of this week.", message: "This week" }),
                  value: "week" as const,
                },
              ]
            : []),
          {
            label: (
              <>
                <CalendarIcon aria-hidden="true" />
                {words(day)}
              </>
            ),
            value: "day",
          },
          ...(withDaysIn
            ? [
                {
                  label: t({
                    description:
                      "By when a new person has to do something: some days after they start there.",
                    message: "After they start",
                  }),
                  value: "daysIn" as const,
                },
              ]
            : []),
          {
            label: t({ description: "Something with no day to be done by.", message: "No date" }),
            value: "none",
          },
        ]}
        value={when.kind}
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
      {when.kind === "daysIn" && there > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under “The day they start”, for the people who started long ago and get the same course now. {day} is a date, such as Monday, January 4.",
            message:
              "{count, plural, one {# person is here already, and has until {day}} other {# people are here already, and have until {day}}}",
            values: {
              count: there,
              day: words(toIsoDay(getDueForThere({ days: when.days, toldOn }))),
            },
          })}
        </p>
      )}
    </fieldset>
  );
}
