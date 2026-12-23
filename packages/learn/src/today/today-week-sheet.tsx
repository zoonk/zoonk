"use client";

import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { useExtracted, useFormatter } from "next-intl";
import { WEEK_ROW_CLASS, WeekDayLetter, useWeekDayText } from "../_components/week-row";
import { useFormatDuration } from "../_utils/time-format";
import { useTodayScreen } from "./today-context";
import { WeekAdded, WeekGain, WeekQuestions } from "./today-week-added";
import { useWeeklyRecap } from "./use-weekly-recap";

const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;
const LEAST_FILL = 8;

type WeekDay = GoalTodayView["week"]["days"][number];

/** Whole minutes, so a day with any time never reads as none. */
function toMinutes(seconds: number): number {
  return Math.ceil(seconds / SECONDS_PER_MINUTE);
}

/** A day's study time as a column beside the week's longest: blue once something was finished on it. */
function WeekDayColumn({ day, isToday, most }: { day: WeekDay; isToday: boolean; most: number }) {
  const format = useFormatter();
  const formatDuration = useFormatDuration();
  const dayText = useWeekDayText();
  const date = isoDateToUtc(day.date);
  const minutes = toMinutes(day.seconds);
  const drawn = minutes > 0 || day.studied;

  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-1.5" data-slot="today-week-day">
      <span className="sr-only">{dayText({ date, isToday, studied: day.studied })}</span>
      {minutes > 0 && <span className="sr-only">{formatDuration(minutes)}</span>}
      <span aria-hidden="true" className="text-2xs h-4 font-mono tabular-nums">
        {minutes > 0 && format.number(minutes)}
      </span>
      <span
        aria-hidden="true"
        className="bg-muted flex h-20 w-full items-end overflow-hidden rounded-lg"
      >
        {drawn && (
          <span
            className={cn("w-full rounded-lg", day.studied ? "bg-success" : "bg-foreground/20")}
            style={{ height: `${Math.max((day.seconds / most) * PERCENT, LEAST_FILL)}%` }}
          />
        )}
      </span>
      <WeekDayLetter date={date} isToday={isToday} />
    </li>
  );
}

function WeekDayColumns() {
  const t = useExtracted();
  const { days, today: localDate } = useTodayScreen().today.week;
  const most = Math.max(1, ...days.map((day) => day.seconds));

  return (
    <ol aria-label={t("This week")} className={cn(WEEK_ROW_CLASS, "gap-2")}>
      {days.map((day) => (
        <WeekDayColumn day={day} isToday={day.date === localDate} key={day.date} most={most} />
      ))}
    </ol>
  );
}

/** The week behind Today's row: its time, each day's share of it, then what it added up to. */
export function TodayWeekSheet() {
  const formatDuration = useFormatDuration();
  const { days } = useTodayScreen().today.week;
  const seconds = days.reduce((total, day) => total + day.seconds, 0);
  const begun = seconds > 0 || days.some((day) => day.studied);
  const { offered, retry, state } = useWeeklyRecap({ enabled: begun });

  return (
    <div className="flex flex-col gap-6">
      {begun && (
        <div className="flex flex-wrap items-baseline gap-x-10 gap-y-4">
          <p className="flex flex-col gap-1">
            <BigQuantity>{formatDuration(toMinutes(seconds))}</BigQuantity>
            <WeekGain of="minutes" state={state} />
          </p>
          {offered && (
            <p className="flex flex-col gap-1">
              <WeekQuestions onRetry={retry} state={state} />
              <WeekGain of="questions" state={state} />
            </p>
          )}
        </div>
      )}

      <WeekDayColumns />
      {begun && offered && <WeekAdded state={state} />}
    </div>
  );
}
