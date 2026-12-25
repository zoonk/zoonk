"use client";

import { TextField } from "@/components/app/text-field";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Toggle } from "@zoonk/ui/components/toggle";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useId } from "react";

/** The day of a test, and its hours when it's on screens and has some. No day is any day, as paper may be. */
export type When = { day: string; ends: string; starts: string };

const MOST_DAYS_AHEAD = 366;

export function toSentWhen({ day, ends, starts }: When) {
  return day ? { day, ends: ends || null, starts: starts || null } : null;
}

/** Whether it can be given: a day that hasn't passed, or any day on paper, and an end after its start. */
export function isGoodWhen({
  hasHours,
  today,
  when: { day, ends, starts },
}: {
  hasHours: boolean;
  today: string;
  when: When;
}): boolean {
  return day ? day >= today && (!ends || !starts || starts < ends) : !hasHours;
}

function Hours({ onChange, when }: { onChange: (when: When) => void; when: When }) {
  const t = useExtracted();

  return (
    <div className="grid grid-cols-2 gap-3">
      <TextField
        label={t({ description: "The time a test opens.", message: "Opens" })}
        onChange={(typed) => onChange({ ...when, starts: typed })}
        type="time"
        value={when.starts}
      />
      <TextField
        label={t({ description: "The time a test closes.", message: "Closes" })}
        onChange={(typed) => onChange({ ...when, ends: typed })}
        type="time"
        value={when.ends}
      />
    </div>
  );
}

export function TestWhen({
  hasHours,
  onChange,
  today,
  when,
}: {
  /** On screens it opens and closes by itself, so it has a day and may have hours. */
  hasHours: boolean;
  onChange: (when: When) => void;
  today: string;
  when: When;
}) {
  const t = useExtracted();
  const dayId = useId();

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor={dayId}>{t("Day")}</FieldLabel>
        <div className="flex items-center gap-2">
          <Input
            className="min-w-0 flex-1"
            id={dayId}
            max={addIsoDays({ day: today, days: MOST_DAYS_AHEAD })}
            min={today}
            onChange={({ target }) => onChange({ ...when, day: target.value })}
            type="date"
            value={when.day}
          />
          {!hasHours && (
            <Toggle
              onPressedChange={() => onChange({ ...when, day: "" })}
              pressed={!when.day}
              size="lg"
              variant="outline"
            >
              {t("Any day")}
            </Toggle>
          )}
        </div>
      </Field>
      {hasHours && <Hours onChange={onChange} when={when} />}
    </div>
  );
}
