"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatWeekday } from "../_utils/iso-date";
import { GoalRing } from "./goal-ring";
import { DoneMark } from "./status-mark";

/** A learner-local day, and whether an activity was finished on it in any goal. */
export type StudiedDay = { date: string; studied: boolean };

/** A week's seven days across the column, Monday first as the plan's week runs. */
export const WEEK_ROW_CLASS = "flex w-full justify-between gap-1";

/** A day of the row: its ring, then its letter under it. */
export const WEEK_DAY_CLASS = "flex min-w-0 flex-col items-center gap-1.5";

const DAY_LETTER_CLASS = "text-2xs font-mono uppercase";

/** The day's letter under its ring; today's is the one that stands out. */
export function WeekDayLetter({ date, isToday }: { date: Date; isToday: boolean }) {
  const formatWeekday = useFormatWeekday();

  return (
    <span
      aria-hidden="true"
      className={cn(DAY_LETTER_CLASS, isToday ? "text-foreground font-medium" : "text-faint")}
      data-slot="week-day-letter"
    >
      {formatWeekday(date, "narrow")}
    </span>
  );
}

/** A day as a screen reader hears it: "Monday: studied", "Wednesday: today", and "Thursday" alone. */
export function useWeekDayText() {
  const t = useExtracted();
  const formatWeekday = useFormatWeekday();

  return ({
    date,
    isToday,
    studied,
  }: {
    date: Date;
    isToday: boolean;
    studied: boolean;
  }): string => {
    const day = formatWeekday(date, "long");

    if (studied) {
      return t("{day}: {status}", {
        day,
        status: t({
          description:
            "[day-status] Screen reader status for a calendar day on which the learner studied.",
          id: "weekDayStudied",
          message: "studied",
        }),
      });
    }

    return isToday ? t("{day}: {status}", { day, status: t("today") }) : day;
  };
}

/** A letter's room while the week loads. */
export function WeekDayLetterSkeleton() {
  return <span className={DAY_LETTER_CLASS}>{"\u00A0"}</span>;
}

/**
 * A day of the week: studied, its ring is closed with a check; any other day is the plain empty
 * ring, today's a step darker. `children` is what a day not studied yet holds, such as a mark.
 */
export function WeekDayRing({
  children,
  className,
  isToday,
  size = "day",
  studied,
}: {
  children?: React.ReactNode;
  /** A size, where the week is a screen's object rather than a row. */
  className?: string;
  isToday: boolean;
  /** `key` is the ring as a mark in a row: a heavier line, and only `children` inside. */
  size?: "day" | "key";
  studied: boolean;
}) {
  return (
    <GoalRing
      className={className}
      share={studied ? 1 : 0}
      size={size}
      track={isToday ? "today" : "default"}
    >
      {studied && size === "day" ? <DoneMark /> : children}
    </GoalRing>
  );
}
