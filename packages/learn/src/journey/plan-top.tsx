"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DaysLeft, useDaysLeftText } from "../_components/days-left";
import { MonthYear } from "../_components/finish-readout";
import { type PhasePart, PhasesMeter } from "../_components/phases-meter";
import { useFormatIsoDate } from "../_utils/iso-date";
import { getPhaseWeight } from "../plan/phase-weight";
import { usePlanScreen } from "../plan/plan-context";
import { PlanDateText } from "../plan/plan-date-text";
import { usePhaseRowName } from "./path-phase-row";
import { getPlanDaysLeft } from "./schedule-state";
import { getLessonShare, useRoadmapFinish } from "./use-roadmap";

/** A readout over the plan's meter, on the Plan's top and the plan's reveal. */
export const READOUT_CLASS = "text-readout text-4xl leading-none";

/** The meter's end, a step under the readout at its start so that one is read first. */
const END_READOUT_CLASS = "text-readout text-2xl leading-none";

/** The days left to a date the learner or the exam set, when the readout counts them. */
function useDaysLeft(): number | null {
  const { goal, paused = false, plan, today } = usePlanScreen();
  const { targetDate, targetDateEstimated } = plan.schedule;
  const exam = goal.kind === "exam";
  const days = getPlanDaysLeft({ exam, paused, targetDate, today });

  return exam || !targetDateEstimated ? days : null;
}

/** Until when: the days left to a date the learner or the exam set, else the month the plan finishes. */
export function PlanEndReadout() {
  const t = useExtracted();
  const daysLeftText = useDaysLeftText();
  const { plan } = usePlanScreen();
  const { targetDateEstimated } = plan.schedule;
  const finish = useRoadmapFinish();
  const days = useDaysLeft();

  if (days !== null) {
    return (
      <span className={cn(END_READOUT_CLASS, "shrink-0")} data-slot="plan-end-readout">
        <span aria-hidden="true">
          <BigQuantity>{daysLeftText(days, { estimated: targetDateEstimated })}</BigQuantity>
        </span>
        <span className="sr-only">
          <DaysLeft days={days} estimated={targetDateEstimated} />
        </span>
      </span>
    );
  }

  if (!finish) {
    return null;
  }

  return (
    <span className="flex shrink-0 items-baseline gap-1.5" data-slot="plan-end-readout">
      <FlagIcon aria-hidden="true" className="text-muted-foreground size-3.5 self-center" />
      <span className="sr-only">{t("You finish")}</span>
      <span className={END_READOUT_CLASS}>
        <MonthYear isoDate={finish.isoDate} />
      </span>
    </span>
  );
}

/** A phase left out because the learner knows it or took it out isn't ahead of them. */
function isDrawn(phase: PlanPhaseView): boolean {
  return phase.state !== "leftOut" || phase.notPlannedReason === "time";
}

/** The phases the meter draws: the ones the plan holds, and the ones its time can't reach dashed. */
function usePhaseParts(): { current: PlanPhaseView | null; parts: PhasePart[] } {
  const { plan } = usePlanScreen();
  const phases = plan.phases.filter((phase) => phase.kind !== "afterExam" && isDrawn(phase));

  return {
    current: phases.find((phase) => phase.state === "current") ?? null,
    parts: phases.map((phase) => ({
      current: phase.state === "current",
      key: phase.index,
      share: getLessonShare(phase),
      uncovered: phase.state === "leftOut",
      weight: getPhaseWeight(phase),
    })),
  };
}

/**
 * The day the readout counts down to, under the meter's end: the readout gives the days, this the
 * date. A finish the readout already shows as its month isn't said twice. The flag is the path's
 * own mark for the end, so the date isn't read as the current phase's.
 */
function EndDayLabel() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const { goal } = usePlanScreen();
  const finish = useRoadmapFinish();
  const days = useDaysLeft();

  if (!finish || days === null) {
    return null;
  }

  const date = formatDate(finish.isoDate, finish.precision === "month" ? "rowMonth" : "row", {
    year: "always",
  });

  return (
    <span className="flex items-center gap-1">
      <FlagIcon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{goal.kind === "exam" ? t("Exam day") : t("End date")}</span>
      {finish.estimate ? (
        <>
          <span aria-hidden="true" className="font-mono tabular-nums">
            {t("~{date}", { date })}
          </span>
          <PlanDateText
            className="sr-only"
            estimate
            isoDate={finish.isoDate}
            precision={finish.precision}
          />
        </>
      ) : (
        <span className="font-mono tabular-nums">{date}</span>
      )}
    </span>
  );
}

/**
 * The phases as one meter, each as wide as its days. For an exam it's the door to the whole path,
 * named over the bar (the phase and the day it ends by) so it isn't read as the "% prepared" above it.
 */
export function PlanMeter({ onOpen }: { onOpen: (() => void) | null }) {
  const t = useExtracted();
  const phaseRowName = usePhaseRowName();
  const { current, parts } = usePhaseParts();
  const currentNumber = current ? parts.findIndex((part) => part.current) + 1 : 0;

  if (parts.length === 0) {
    return null;
  }

  const meter = <PhasesMeter parts={parts} />;

  if (!onOpen) {
    return <div className="mt-3">{meter}</div>;
  }

  return (
    <button
      aria-haspopup="dialog"
      className="hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -mx-bleed px-bleed mt-1 flex min-h-11 flex-col gap-2 rounded-lg py-2 text-left transition-colors outline-none focus-visible:ring-[3px]"
      data-slot="plan-meter"
      onClick={onOpen}
      type="button"
    >
      <span className="sr-only">{t("Your path")}</span>
      <span className="text-muted-foreground flex w-full items-center justify-between gap-3 text-xs">
        <span className="text-foreground min-w-0 font-medium text-pretty">
          {current &&
            t({
              description:
                "Over the plan's meter of phases: which phase the learner is in, of how many, and its name.",
              message: "Phase {number} of {total}: {name}",
              values: {
                name: phaseRowName(current),
                number: String(currentNumber),
                total: String(parts.length),
              },
            })}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <EndDayLabel />
          <RowChevron />
        </span>
      </span>
      {meter}
    </button>
  );
}
