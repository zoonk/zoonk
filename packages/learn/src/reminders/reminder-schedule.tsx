"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { WEEKDAYS_FROM_MONDAY } from "@zoonk/utils/calendar-day";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useFormatWeekday } from "../_utils/iso-date";
import { useFormatTimeOfDay } from "../_utils/time-format";
import { LearnLink } from "../learn-link";
import { ReminderTimeSelect } from "./reminder-time";
import { useOtherZoneName } from "./reminder-zone";

/**
 * The time a reminder goes out, large, and Change: the time list itself lies over the button, so
 * the phone's own picker opens. With another time zone than the device's, it's named under.
 */
export function ReminderTimeReadout({
  disabled,
  namesZone,
  onChange,
  time,
  timeZone,
}: {
  disabled: boolean;
  namesZone: boolean;
  onChange: (time: string) => void;
  time: string;
  timeZone: string;
}) {
  const t = useExtracted();
  const formatTime = useFormatTimeOfDay();
  const otherZone = useOtherZoneName(timeZone);
  const zone = namesZone ? otherZone : null;
  const zoneId = useId();

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end justify-between gap-4">
        <BigQuantity className="text-6xl">{formatTime(time)}</BigQuantity>
        <span className="has-focus-visible:ring-ring/50 relative mb-1 shrink-0 rounded-lg has-focus-visible:ring-[3px]">
          <span
            aria-hidden="true"
            className={buttonVariants({ size: "default", variant: "outline" })}
          >
            <ClockIcon aria-hidden="true" data-icon="inline-start" />
            {t({
              description: "Opens the list of times to pick when the study reminder goes out.",
              message: "Change",
            })}
          </span>
          <ReminderTimeSelect
            aria-describedby={zone ? zoneId : undefined}
            aria-label={t({
              description: "The time of day a study reminder goes out, not an amount of time",
              id: "studyReminderTime",
              message: "Time",
            })}
            className="absolute! inset-0 w-full opacity-0! *:h-full"
            disabled={disabled}
            onChange={onChange}
            time={time}
          />
        </span>
      </div>
      {zone && (
        <p className="text-muted-foreground text-sm" id={zoneId}>
          {zone}
        </p>
      )}
    </div>
  );
}

/**
 * The week from Monday as seven marks: a study day filled, a rest day dashed. They're the plan's
 * days, so the row opens the plan's Adjust sheet to change them.
 */
export function StudyDayMarks({ href, studyDays }: { href: string; studyDays: readonly number[] }) {
  const t = useExtracted();
  const formatWeekday = useFormatWeekday();
  const studied = WEEKDAYS_FROM_MONDAY.filter((weekday) => studyDays.includes(weekday));

  return (
    <LearnLink
      aria-label={t({
        description:
          "Names the row of study day marks on Reminders, which opens the plan to change them, such as “Study days: Monday, Tuesday. Change them in your plan”.",
        message: "Study days: {days}. Change them in your plan",
        values: { days: studied.map((weekday) => formatWeekday(weekday)).join(", ") },
      })}
      className="focus-visible:ring-ring/50 flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-[3px] sm:self-start"
      href={href}
    >
      <span aria-hidden="true" className="text-muted-foreground text-sm">
        {t({
          description:
            "Small label over the seven weekday marks on Reminders: the days the learner's plan has them study.",
          message: "Study days",
        })}
      </span>
      <span className="flex justify-between gap-1 sm:justify-start sm:gap-2">
        {WEEKDAYS_FROM_MONDAY.map((weekday) => {
          const study = studyDays.includes(weekday);

          return (
            <span
              aria-hidden="true"
              className={cn(
                "flex size-10 items-center justify-center rounded-full font-mono text-sm sm:size-11",
                study
                  ? "bg-foreground text-background"
                  : "border-faint text-muted-foreground border border-dashed",
              )}
              key={weekday}
            >
              {formatWeekday(weekday, "narrow")}
            </span>
          );
        })}
      </span>
    </LearnLink>
  );
}
