"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { GiveWhen } from "@/components/give/give-when";
import { type When, getProposedDay } from "@/components/give/giving";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type GivenDay = { dueInDays: number | null; dueOn: Date | null };

/** One that passed can't be picked again, so it starts from a week from now. */
function toWhen({ dueInDays, dueOn }: GivenDay, today: Date): When {
  if (dueInDays !== null) {
    return { days: dueInDays, kind: "daysIn" };
  }

  return dueOn
    ? { day: dueOn < today ? getProposedDay(today) : toIsoDay(dueOn), kind: "day" }
    : { kind: "none" };
}

export function DaySheet({
  busy,
  day,
  note,
  onClose,
  onSave,
  title,
  today,
  withDaysIn = false,
}: {
  busy: boolean;
  day: GivenDay;
  note: string;
  onClose: () => void;
  onSave: (when: When) => void;
  title: string;
  today: Date;
  withDaysIn?: boolean;
}) {
  const t = useExtracted();
  const [when, setWhen] = useState(() => toWhen(day, today));

  return (
    <FactSheet
      busy={busy}
      done={t("Save")}
      onClose={onClose}
      onDone={() => onSave(when)}
      title={title}
    >
      <GiveWhen
        lawDays={day.dueInDays}
        onChange={setWhen}
        today={today}
        when={when}
        withDaysIn={withDaysIn}
      />
      <p className="text-muted-foreground text-sm">{note}</p>
    </FactSheet>
  );
}
