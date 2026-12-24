"use client";

import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useId } from "react";

/** The day a test is open on screens, and its hours when it has some. */
export type When = { day: string; ends: string; starts: string };

const MOST_DAYS_AHEAD = 366;

export function toSentWhen({ day, ends, starts }: When) {
  return { day, ends: ends || null, starts: starts || null };
}

/** Whether it can be given: a day, and an end after its start. */
export function isGoodWhen({ day, ends, starts }: When, today: string): boolean {
  return day >= today && (!ends || !starts || starts < ends);
}

export function TestWhen({
  onChange,
  today,
  when,
}: {
  onChange: (when: When) => void;
  today: string;
  when: When;
}) {
  const t = useExtracted();
  const [dayId, startsId, endsId] = [useId(), useId(), useId()];

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor={dayId}>{t("Day")}</FieldLabel>
        <Input
          id={dayId}
          max={addIsoDays({ day: today, days: MOST_DAYS_AHEAD })}
          min={today}
          onChange={({ target }) => onChange({ ...when, day: target.value })}
          type="date"
          value={when.day}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor={startsId}>
            {t({ description: "The time a test opens.", message: "Opens" })}
          </FieldLabel>
          <Input
            id={startsId}
            onChange={({ target }) => onChange({ ...when, starts: target.value })}
            type="time"
            value={when.starts}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={endsId}>
            {t({ description: "The time a test closes.", message: "Closes" })}
          </FieldLabel>
          <Input
            id={endsId}
            onChange={({ target }) => onChange({ ...when, ends: target.value })}
            type="time"
            value={when.ends}
          />
        </Field>
      </div>
    </div>
  );
}
