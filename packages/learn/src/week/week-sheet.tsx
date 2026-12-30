"use client";

import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { useExtracted, useFormatter } from "next-intl";
import { WEEK_ROW_CLASS, WeekDayLetter, useWeekDayText } from "../_components/week-row";
import { useFormatDuration } from "../_utils/time-format";
import { type ReadWeeklyRecap, useWeeklyRecap } from "./use-weekly-recap";
import { WeekAdded, WeekGain, WeekQuestions } from "./week-added";

const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;
const LEAST_FILL = 8;

type StudyWeek = GoalLearnView["week"];
type WeekDay = StudyWeek["days"][number];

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
    <li className="flex min-w-0 flex-1 flex-col items-center gap-1.5" data-slot="week-day">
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

function WeekDayColumns({ week: { days, today: localDate } }: { week: StudyWeek }) {
  const t = useExtracted();
  const most = Math.max(1, ...days.map((day) => day.seconds));

  return (
    <ol aria-label={t("This week")} className={cn(WEEK_ROW_CLASS, "gap-2")}>
      {days.map((day) => (
        <WeekDayColumn day={day} isToday={day.date === localDate} key={day.date} most={most} />
      ))}
    </ol>
  );
}

export type WeekSheetProps = {
  collectionHref: string;
  readWeeklyRecap?: ReadWeeklyRecap;
  week: StudyWeek;
};

/** A goal's week in its sheet: its time, each day's share of it, then what it added up to. */
export function WeekSheet({ collectionHref, readWeeklyRecap, week }: WeekSheetProps) {
  const formatDuration = useFormatDuration();
  const { days } = week;
  const seconds = days.reduce((total, day) => total + day.seconds, 0);
  const begun = seconds > 0 || days.some((day) => day.studied);
  const { offered, retry, state } = useWeeklyRecap({ enabled: begun, readWeeklyRecap });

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

      <WeekDayColumns week={week} />
      {begun && offered && <WeekAdded collectionHref={collectionHref} state={state} />}
    </div>
  );
}
