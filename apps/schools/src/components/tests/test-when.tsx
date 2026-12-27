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
  today,
  when: { day, ends, lastDay, starts },
}: {
  hasHours: boolean;
  today: string;
  when: When;
}): boolean {
  if (!day) {
    return !hasHours;
  }

  const last = lastDay || day;
  return day >= today && (last > day || (last === day && (!ends || !starts || starts < ends)));
}

/** One day is the usual, so the last one is a press away and takes the button's own place. */
function LastDay({
  max,
  onChange,
  when,
}: {
  max: string;
  onChange: (when: When) => void;
  when: When;
}) {
  const t = useExtracted();
  const id = useId();
  const { day, lastDay } = when;

  if (!lastDay) {
    return (
      <Button
        className="self-end"
        disabled={!day}
        onClick={() => onChange({ ...when, lastDay: addIsoDays({ day, days: 1 }) })}
        size="lg"
        variant="outline"
      >
        {t({
          description: "[button] Keeps a test open from its first day to a later one.",
          message: "Several days",
        })}
      </Button>
    );
  }

  return (
    <Field>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{t("Last day")}</FieldLabel>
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
      </div>
      <Input
        autoFocus
        id={id}
        max={max}
        min={day}
        onChange={({ target }) => target.value && onChange({ ...when, lastDay: target.value })}
        type="date"
        value={lastDay}
      />
    </Field>
  );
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
  const max = addIsoDays({ day: today, days: MOST_DAYS_AHEAD });

  const pickDay = (day: string) => {
    const { lastDay } = when;
    onChange({ ...when, day, lastDay: lastDay && lastDay < day ? day : lastDay });
  };

  if (hasHours) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={when.lastDay ? t("First day") : t("Day")}
            max={max}
            min={today}
            onChange={pickDay}
            type="date"
            value={when.day}
          />
          <LastDay max={max} onChange={onChange} when={when} />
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
        <Toggle onPressedChange={() => pickDay("")} pressed={!when.day} size="lg" variant="outline">
          {t("Any day")}
        </Toggle>
      </div>
    </Field>
  );
}
