"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { usePlanScreen } from "../plan/plan-context";
import { useFormatPlanDate } from "../plan/plan-date-text";
import { useShortDays } from "../plan/use-short-plan";
import { getPhaseEnd } from "./phase-dates";

/** A phase's end from the shared rule (`getPhaseEnd`), a short plan's days already said. */
export function usePhaseEnd() {
  const shortDays = useShortDays();
  const { paused, plan } = usePlanScreen();

  return function phaseEnd(phase: PlanPhaseView) {
    const end = paused ? null : getPhaseEnd({ phase, plan });

    if (end && "short" in end) {
      const days = shortDays(end.short);
      return days ? { days } : null;
    }

    return end;
  };
}

/** "Ends Dec 12", or "Ends ~Dec 12" where the date is shown as an estimate. */
function useEndsWords() {
  const t = useExtracted();

  return (date: string) =>
    t({
      description:
        'When a phase of the plan ends. {date} is a day, like "Dec 12", shown as "~Dec 12" or "~Jan" when it\'s an estimate.',
      message: "Ends {date}",
      values: { date },
    });
}

/** How a phase's end is read aloud: "Ends Dec 12", "Ends around Dec 12", "Ends later", or a short plan's days. */
export function usePhaseEndSpoken() {
  const t = useExtracted();
  const phaseEnd = usePhaseEnd();
  const formatPlanDate = useFormatPlanDate();
  const endsWords = useEndsWords();

  return function phaseEndSpoken(phase: PlanPhaseView): string | null {
    const end = phaseEnd(phase);

    if (!end) {
      return null;
    }

    if ("days" in end) {
      return end.days;
    }

    if ("later" in end) {
      return t("Ends later");
    }

    const date = formatPlanDate(end.isoDate, { precision: end.precision });

    return end.estimate
      ? t({
          description:
            'In the month form, {date} is a month, like "Jan"; in the year form, a year, like "2031"; otherwise a day, like "Dec 12".',
          message:
            "{dateKind, select, month {Ends around {date}} year {Ends around {date}} other {Ends around {date}}}",
          values: { date, dateKind: end.precision },
        })
      : endsWords(date);
  };
}

/**
 * When a phase ends. In a column of dates (a row's end, the timeline's axis) the place says it's
 * the end, so the date stands alone in the data face: "Dec 12", "~Dec 12", "~Jan" or "~2031"; a phase
 * whose work has no place yet reads "Later" in words. Under the
 * compact bar nothing else says so, so `labelled` names it in words: "Ends ~Dec 12". Either is read
 * aloud as "Ends around Dec 12".
 */
export function PhaseWhen({
  className,
  labelled = false,
  phase,
}: {
  className?: string;
  labelled?: boolean;
  phase: PlanPhaseView;
}) {
  const t = useExtracted();
  const phaseEnd = usePhaseEnd();
  const phaseEndSpoken = usePhaseEndSpoken();
  const formatPlanDate = useFormatPlanDate();
  const endsWords = useEndsWords();
  const end = phaseEnd(phase);

  if (!end) {
    return null;
  }

  if ("days" in end) {
    return (
      <span className={cn(className, "font-sans")} data-slot="phase-when">
        {end.days}
      </span>
    );
  }

  if ("later" in end) {
    return (
      <span className={cn(className, "font-sans whitespace-nowrap")} data-slot="phase-when">
        <span aria-hidden="true">{labelled ? t("Ends later") : t("Later")}</span>
        <span className="sr-only">{t("Ends later")}</span>
      </span>
    );
  }

  const date = formatPlanDate(end.isoDate, { precision: end.precision });
  const shownDate = end.estimate ? t("~{date}", { date }) : date;

  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        labelled ? "font-sans" : "font-mono",
        className,
      )}
      data-slot="phase-when"
    >
      <span aria-hidden="true">{labelled ? endsWords(shownDate) : shownDate}</span>
      <span className="sr-only">{phaseEndSpoken(phase)}</span>
    </span>
  );
}
