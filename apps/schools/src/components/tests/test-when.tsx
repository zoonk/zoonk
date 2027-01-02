"use client";

import { TextField } from "@/components/app/text-field";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Toggle } from "@zoonk/ui/components/toggle";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";

/**
 * The day of a test, and its hours when it's on screens and has some. No day is any day, as paper may be. A last
 * day is only for one on screens that stays open after its first.
 */
export type When = { day: string; ends: string; lastDay: string; starts: string };

const MOST_DAYS_AHEAD = 366;

export function toSentWhen({ day, ends, lastDay, starts }: When) {
  return day
    ? { day, ends: ends || null, starts: starts || null, ...(lastDay && { lastDay }) }
    : null;
}

/** Whether it can be given: a day that hasn't passed, or any day on paper, and an end after its start. */
export function isGoodWhen({
  hasHours,
  last: latest,
  today,
  when: { day, ends, lastDay, starts },
}: {
  hasHours: boolean;
  /** The last day it may be on. */
  last?: string | null;
  today: string;
  when: When;
}): boolean {
  if (!day) {
    return !hasHours && !latest;
  }

  const last = lastDay || day;

  if (latest && last > latest) {
    return false;
  }

  return day >= today && (last > day || (last === day && (!ends || !starts || starts < ends)));
}

/** One end of a test open over several days: its day, and an hour of that day when it has one. */
function DayAndHour({
  autoFocus = false,
  day,
  end,
  label,
  max,
  min,
  onDay,
  onTime,
  time,
}: {
  autoFocus?: boolean;
  day: string;
  end?: React.ReactNode;
  label: string;
  max: string;
  min: string;
  onDay: (day: string) => void;
  onTime: (time: string) => void;
  time: string;
}) {
  const t = useExtracted();
  const labelId = useId();

  return (
    <div aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2" role="group">
      <div className="flex items-center justify-between gap-2 text-sm leading-snug font-medium">
        <span id={labelId}>{label}</span>
        {end}
      </div>
      <Input
        aria-label={t("Day")}
        autoFocus={autoFocus}
        max={max}
        min={min}
        onChange={({ target }) => target.value && onDay(target.value)}
        type="date"
        value={day}
      />
      <Input
        aria-label={t({ description: "An hour of the day.", message: "Time" })}
        onChange={({ target }) => onTime(target.value)}
        type="time"
        value={time}
      />
    </div>
  );
}

/** Each day with its own hour under it, so nobody takes them for the hours of every day. */
function SeveralDays({
  max,
  onChange,
  onDay,
  today,
  when,
}: {
  max: string;
  onChange: (when: When) => void;
  onDay: (day: string) => void;
  today: string;
  when: When;
}) {
  const t = useExtracted();
  const { day, ends, lastDay, starts } = when;

  return (
    <div className="grid grid-cols-2 gap-3">
      <DayAndHour
        day={day}
        label={t({ description: "[time] The time a test opens.", message: "Opens" })}
        max={max}
        min={today}
        onDay={onDay}
        onTime={(time) => onChange({ ...when, starts: time })}
        time={starts}
      />
      <DayAndHour
        autoFocus
        day={lastDay}
        end={
          <Button
            aria-label={t({
              description: "[button] Makes a test open over several days be on one day again.",
              message: "Only one day",
            })}
            className="-my-1"
            onClick={() => onChange({ ...when, lastDay: "" })}
            size="icon-xs"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        }
        label={t({ description: "The time a test closes.", message: "Closes" })}
        max={max}
        min={day}
        onDay={(last) => onChange({ ...when, lastDay: last })}
        onTime={(time) => onChange({ ...when, ends: time })}
        time={ends}
      />
    </div>
  );
}

function Hours({ onChange, when }: { onChange: (when: When) => void; when: When }) {
  const t = useExtracted();

  return (
    <div className="grid grid-cols-2 gap-3">
      <TextField
        label={t({ description: "[time] The time a test opens.", message: "Opens" })}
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
  last,
  onChange,
  today,
  when,
}: {
  /** On screens it opens and closes by itself, so it has a day and may have hours. */
  hasHours: boolean;
  /** The last day it may be on, which gives it a day. Null for whichever suits its teacher. */
  last?: string | null;
  onChange: (when: When) => void;
  today: string;
  when: When;
}) {
  const t = useExtracted();
  const dayId = useId();
  const max = last ?? addIsoDays({ day: today, days: MOST_DAYS_AHEAD });

  const pickDay = (day: string) => {
    const { lastDay } = when;
    onChange({ ...when, day, lastDay: lastDay && lastDay < day ? day : lastDay });
  };

  if (hasHours && when.lastDay) {
    return <SeveralDays max={max} onChange={onChange} onDay={pickDay} today={today} when={when} />;
  }

  // One day is the usual, so more of them are a press away.
  if (hasHours) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={t("Day")}
            max={max}
            min={today}
            onChange={pickDay}
            type="date"
            value={when.day}
          />
          <Button
            className="self-end"
            disabled={!when.day || when.day >= max}
            onClick={() => onChange({ ...when, lastDay: addIsoDays({ day: when.day, days: 1 }) })}
            size="lg"
            variant="outline"
          >
            {t({
              description: "[button] Keeps a test open from its first day to a later one.",
              message: "Several days",
            })}
          </Button>
        </div>
        <Hours onChange={onChange} when={when} />
      </div>
    );
  }

  return (
    <Field>
      <FieldLabel htmlFor={dayId}>{t("Day")}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input
          className="min-w-0 flex-1"
          id={dayId}
          max={max}
          min={today}
          onChange={({ target }) => pickDay(target.value)}
          type="date"
          value={when.day}
        />
        {!last && (
          <Toggle
            onPressedChange={() => pickDay("")}
            pressed={!when.day}
            size="lg"
            variant="outline"
          >
            {t("Any day")}
          </Toggle>
        )}
      </div>
    </Field>
  );
}
