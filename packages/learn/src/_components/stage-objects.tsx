"use client";

import { LevelBelt } from "@zoonk/ui/components/belt";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { BellIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../_utils/locale";
import { GainMeter } from "./gain-meter";
import { GoalRing } from "./goal-ring";
import { type StudiedDay, WeekDayLetter, WeekDayRing, useWeekDayText } from "./week-row";

type Arrives = { delayMs: number } | null;

/** A level reached, as a story screen's object: the belt with a stripe per level, the new one ringed. */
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
    <LevelBelt
      arrives={arrives}
      className="mb-4 w-full max-w-75 lg:max-w-104 [@media(height<36em)]:mb-0 [@media(height<36em)]:max-w-48"
      color={color}
      level={level}
      marked
    />
  );
}

const PERCENT = 100;

/** Energy as a story screen's object: its battery over the number, charging from `from` once. */
export function StageEnergy({ energy, from }: { energy: number; from?: number }) {
  return (
    <EnergyBattery
      className="mb-2 w-44 max-w-[85%] lg:w-56 [@media(height<36em)]:mb-0 [@media(height<36em)]:w-24"
      from={from === undefined ? undefined : from / PERCENT}
      share={energy / PERCENT}
      size="object"
    />
  );
}

const TODAY_HALO = "shadow-[0_0_0_7px_color-mix(in_oklab,var(--success)_18%,transparent)]";

const DAY_SIZE =
  "size-9 [&>svg:not(:first-child)]:size-4 [@media(width<20em)]:size-4.5 [@media(width<20em)]:[&>svg:not(:first-child)]:size-2.5";

const TODAY_SIZE = "size-14 lg:size-16 [@media(width<20em)]:size-7";

type StageDay = StudiedDay & { isToday: boolean; reminder: boolean };

function StageDayMark({ arrives, day }: { arrives: boolean; day: StageDay }) {
  if (day.isToday && day.studied) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "bg-success text-background flex items-center justify-center rounded-full [@media(width<20em)]:[&>svg]:size-4",
          TODAY_SIZE,
          TODAY_HALO,
          arrives && "animate-settle",
        )}
        data-slot="stage-week-today"
      >
        <CheckIcon aria-hidden="true" className="size-7" />
      </span>
    );
  }

  if (day.reminder) {
    return (
      <GoalRing className={DAY_SIZE} share={0} track="reminder">
        <BellIcon className="text-success-text" data-slot="stage-week-bell" />
      </GoalRing>
    );
  }

  return (
    <WeekDayRing
      className={day.isToday ? TODAY_SIZE : DAY_SIZE}
      isToday={day.isToday}
      studied={day.studied}
    />
  );
}

/**
 * The week as a story screen's object: seven rings across the column, today's the large filled one
 * once the learner studied. `reminder` puts a bell in
 * tomorrow's when it's in this week. `arrives` settles today's in, once.
 */
export function StageWeek({
  arrives = false,
  days,
  reminder = false,
  today,
}: {
  arrives?: boolean;
  /** The learner-local week, Monday first. */
  days: readonly StudiedDay[];
  reminder?: boolean;
  today: string;
}) {
  const t = useExtracted();
  const dayText = useWeekDayText();
  const bellDate = reminder ? addIsoDays({ day: today, days: 1 }) : null;

  return (
    <ul
      className="mb-4 flex w-full items-end justify-between [@media(height<36em)]:mb-0"
      data-slot="stage-week"
    >
      {days.map((shown) => {
        const day = { ...shown, isToday: shown.date === today, reminder: shown.date === bellDate };
        const date = isoDateToUtc(day.date);

        return (
          <li className="flex flex-col items-center gap-2" key={day.date}>
            <span className="flex h-14 items-center lg:h-16 [@media(width<20em)]:h-7">
              <StageDayMark arrives={arrives} day={day} />
            </span>
            <WeekDayLetter date={date} isToday={day.isToday} />
            <span className="sr-only">
              {dayText({ date, isToday: day.isToday, studied: day.studied })}
              {day.reminder &&
                t({
                  description:
                    "Read aloud after tomorrow's weekday, where the learner can ask for a study reminder.",
                  message: ", reminder",
                })}
            </span>
          </li>
        );
      })}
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
      <p className="text-readout [@media(height<36em)]:text-readout-public flex items-start text-[5.5rem] lg:text-[7rem]">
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
