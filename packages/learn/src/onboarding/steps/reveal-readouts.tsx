"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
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

/**
 * What the plan asks a day and when it ends, over its phases: the Plan's own top. It opens the plan's
 * editor, where the time and the date change.
 */
export function RevealReadouts({ onAdjust }: { onAdjust: () => void }) {
  const t = useExtracted();

  return (
    <button
      aria-haspopup="dialog"
      className="hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -mx-bleed px-bleed flex flex-col rounded-lg py-2 text-left transition-colors outline-none focus-visible:ring-[3px]"
      data-slot="reveal-readouts"
      onClick={onAdjust}
      type="button"
    >
      <span className="sr-only">{t("Adjust plan")}</span>
      <span className="flex w-full items-end gap-3">
        <span className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <TimeReadout />
          <PlanEndReadout />
        </span>
        {/* As tall as the end date's line, so the chevron sits on its middle, as its flag does. */}
        <span className="flex h-6 shrink-0 items-center">
          <RowChevron />
        </span>
      </span>
      <PlanMeter onOpen={null} />
    </button>
  );
}
