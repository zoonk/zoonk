"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useFormatTimeOfDay } from "../_utils/time-format";
import { ReminderTimeSelect } from "./reminder-time";
import { useOtherZoneName } from "./reminder-zone";

/**
 * The time a reminder goes out, large, and Change: the time list itself lies over the button, so
 * the phone's own picker opens. Its label says how often, and names a time zone that isn't the
 * device's.
 */
export function ReminderTimeReadout({
  canChange,
  namesZone,
  onChange,
  time,
  timeZone,
}: {
  canChange: boolean;
  namesZone: boolean;
  onChange: (time: string) => void;
  time: string;
  timeZone: string;
}) {
  const t = useExtracted();
  const formatTime = useFormatTimeOfDay();
  const otherZone = useOtherZoneName(timeZone);
  const zone = namesZone ? otherZone : null;
  const labelId = useId();

  const change = t({
    description: "Opens the list of times to pick when the study reminder goes out.",
    message: "Change",
  });

  const timeLabel = t({
    description: "The time of day a study reminder goes out, not an amount of time",
    id: "studyReminderTime",
    message: "Time",
  });

  const everyDay = t({
    description: "Under the time a study reminder goes out: how often it does.",
    message: "Every day",
  });

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <BigQuantity className={canChange ? "text-6xl" : "text-muted-foreground text-6xl"}>
          {formatTime(time)}
        </BigQuantity>
        {canChange && (
          <span className="has-focus-visible:ring-ring/50 relative mb-1 shrink-0 rounded-lg has-focus-visible:ring-[3px]">
            <span
              aria-hidden="true"
              className={buttonVariants({ size: "default", variant: "outline" })}
            >
              <ClockIcon aria-hidden="true" data-icon="inline-start" />
              {change}
            </span>
            <ReminderTimeSelect
              aria-describedby={labelId}
              aria-label={[change, timeLabel].join(FACT_SEPARATOR)}
              className="absolute! inset-x-0 top-1/2 w-full -translate-y-1/2 opacity-0!"
              onChange={onChange}
              time={time}
            />
          </span>
        )}
      </div>
      <p className="text-muted-foreground text-sm" id={labelId}>
        {zone ? [everyDay, zone].join(FACT_SEPARATOR) : everyDay}
      </p>
    </div>
  );
}
