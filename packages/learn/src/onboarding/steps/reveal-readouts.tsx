"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { useFormatDuration } from "../../_utils/time-format";
import { PlanEndReadout, PlanMeter, READOUT_CLASS } from "../../journey/plan-top";
import { usePlanScreen } from "../../plan/plan-context";
import { useStudyDaysText } from "../../plan/use-study-days-text";

/** The time a day, big; a week that isn't the same every day says which days or the weekend's time. */
function TimeReadout() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const studyDaysText = useStudyDaysText();
  const { plan } = usePlanScreen();
  const { shape, weekdayMinutes } = plan.schedule;
  const time = formatDuration(shape.weekdays);

  if (shape.weekend === null && weekdayMinutes.every((minutes) => minutes > 0)) {
    return (
      <span className={READOUT_CLASS} data-slot="reveal-time">
        <BigQuantity>{t("{time} a day", { time })}</BigQuantity>
      </span>
    );
  }

  return (
    <span className="flex min-w-0 flex-col gap-1" data-slot="reveal-time">
      <span className={READOUT_CLASS}>
        <BigQuantity>{time}</BigQuantity>
      </span>
      <span className="text-muted-foreground text-xs">
        {shape.weekend === null
          ? studyDaysText(weekdayMinutes)
          : t("{time} on weekends", { time: formatDuration(shape.weekend) })}
      </span>
    </span>
  );
}

/** What the plan asks a day and when it ends, over its phases: the Plan's own top. */
export function RevealReadouts() {
  return (
    <div className="flex flex-col" data-slot="reveal-readouts">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <TimeReadout />
        <PlanEndReadout />
      </div>
      <PlanMeter onOpen={null} />
    </div>
  );
}
