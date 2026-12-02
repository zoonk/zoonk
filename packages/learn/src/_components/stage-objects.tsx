"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { CheckIcon } from "lucide-react";
import { useFormatter } from "next-intl";
import { useFormatWeekday } from "../_utils/iso-date";
import { useAppLocale } from "../_utils/locale";
import { type StudySession } from "../session/session-types";
import { BeltBadge } from "./belt-badge";
import { BeltTicks } from "./belt-ticks";
import { GainMeter } from "./gain-meter";
import { ProgressRing } from "./progress-ring";
import { WeekDayLetter, WeekDayRing, useWeekDayStatus } from "./week-row";

type Arrives = { delayMs: number } | null;

/** A level reached, as a story screen's object: the number on its belt over the belt's ten ticks, the new one ringed. */
export function StageLevel({
  arrives = null,
  color,
  level,
}: {
  arrives?: Arrives;
  color: BeltColor;
  level: number;
}) {
  return (
    <div
      className="flex w-full flex-col items-center gap-7 pb-6 lg:gap-9 [@media(height<36em)]:gap-4 [@media(height<36em)]:pb-2"
      data-slot="stage-level"
    >
      <BeltBadge arrives={arrives} color={color} level={level} size="stage" />
      <BeltTicks
        className="h-2.5 max-w-83.5 gap-1.5 lg:h-3 lg:max-w-lg lg:gap-2"
        color={color}
        delayMs={arrives?.delayMs}
        filling={1}
        level={level}
        marked
      />
    </div>
  );
}

const PERCENT = 100;

/** Energy as a story screen's object: its ring with the number inside, filling from `from` once. */
export function StageEnergy({ energy, from }: { energy: number; from?: number }) {
  const format = useFormatter();

  return (
    <div
      className="relative mb-4 flex size-48 items-center justify-center [@media(height<36em)]:mb-0 [@media(height<36em)]:size-28"
      data-slot="stage-energy"
    >
      <ProgressRing
        className="absolute inset-0 size-full [&_circle]:stroke-[7.5]"
        fillsFrom={from === undefined ? undefined : from / PERCENT}
        share={energy / PERCENT}
        tone="energy"
      />
      <span className="text-readout relative text-[4.5rem] [@media(height<36em)]:text-[2.5rem]">
        {format.number(energy)}
      </span>
    </div>
  );
}

type WeekDay = StudySession["week"]["days"][number];

const TODAY_HALO = "shadow-[0_0_0_7px_color-mix(in_oklab,var(--success)_18%,transparent)]";

function StageWeekDay({
  arrives,
  day,
  localDate,
  status,
}: {
  arrives: boolean;
  day: WeekDay;
  localDate: Date;
  status: string;
}) {
  const formatWeekday = useFormatWeekday();

  return (
    <li className="flex flex-col items-center gap-2">
      <span className="flex h-14 items-center lg:h-16 [@media(width<20em)]:h-7">
        {day.isToday && day.hitGoal ? (
          <span
            aria-hidden="true"
            className={cn(
              "bg-success text-background flex size-14 items-center justify-center rounded-full lg:size-16 [@media(width<20em)]:size-7 [@media(width<20em)]:[&>svg]:size-4",
              TODAY_HALO,
              arrives && "animate-settle",
            )}
            data-slot="stage-week-today"
          >
            <CheckIcon aria-hidden="true" className="size-7" />
          </span>
        ) : (
          <WeekDayRing
            className={
              day.isToday
                ? "size-14 lg:size-16 [@media(width<20em)]:size-7"
                : "size-9 [&>svg:not(:first-child)]:size-4 [@media(width<20em)]:size-4.5 [@media(width<20em)]:[&>svg:not(:first-child)]:size-2.5"
            }
            day={day}
            localDate={localDate}
          />
        )}
      </span>
      <WeekDayLetter date={day.date} isToday={day.isToday} />
      <span className="sr-only">{`${formatWeekday(day.date, "long")}: ${status}`}</span>
    </li>
  );
}

/**
 * The week as a story screen's object: seven rings across the column, today's the large filled one
 * once its list is done. `arrives` settles today's in, once.
 */
export function StageWeek({
  arrives = false,
  days,
  examGoal = false,
  localDate,
}: {
  arrives?: boolean;
  days: readonly WeekDay[];
  examGoal?: boolean;
  localDate: Date;
}) {
  const dayStatus = useWeekDayStatus({ examGoal, localDate });

  return (
    <ul className="flex w-full items-end justify-between self-center" data-slot="stage-week">
      {days.map((day) => (
        <StageWeekDay
          arrives={arrives}
          day={day}
          key={day.date.toISOString()}
          localDate={localDate}
          status={dayStatus(day)}
        />
      ))}
    </ul>
  );
}

/**
 * A goal's progress as a story screen's object: how far it is, large with a small percent sign,
 * over the meter with what today added. Shares are 0 to 1.
 */
export function StageGoal({
  arrives = false,
  before,
  gained,
}: {
  arrives?: boolean;
  before: number;
  gained: number;
}) {
  const locale = getFormattingLocale(useAppLocale());

  const parts = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    style: "percent",
  }).formatToParts(before + gained);

  return (
    <div
      className="flex w-full flex-col items-center gap-8 pb-4 [@media(height<36em)]:gap-4 [@media(height<36em)]:pb-0"
      data-slot="stage-goal"
    >
      <p className="text-readout flex items-start text-[5.5rem] lg:text-[7rem] [@media(height<36em)]:text-[3.5rem]">
        {parts.map((part) =>
          part.type === "percentSign" ? (
            <span
              className="text-muted-foreground mx-[0.04em] mt-[0.14em] text-[0.34em] tracking-normal"
              key={part.type}
            >
              {part.value}
            </span>
          ) : (
            part.value
          ),
        )}
      </p>
      <GainMeter arrives={arrives} before={before} gained={gained} />
    </div>
  );
}
