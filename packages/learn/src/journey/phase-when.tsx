"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { isInAnotherYear } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { usePlanScreen } from "../plan/plan-context";
import { useFormatPlanDate } from "../plan/plan-date-text";
import { useShortDays } from "../plan/use-short-plan";
import { type DatePrecision, getPhaseEnd } from "./phase-dates";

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

/** "Ends Sat, Dec 12", "Ends Jan 2027" or "Ends 2031": a day, a month and a year take their own words. */
function useEndsWords() {
  const t = useExtracted();

  return (date: string, dateKind: DatePrecision) =>
    t({
      description:
        'When a phase of the plan ends. In the month form, {date} is a month and year, like "Jan 2028"; in the year form, a year, like "2031"; otherwise a day, like "Sat, Dec 12".',
      message: "{dateKind, select, month {Ends {date}} year {Ends {date}} other {Ends {date}}}",
      values: { date, dateKind },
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
      : endsWords(date, end.precision);
  };
}

/**
 * When a phase ends. In a column of dates (a row's end, the meter's labels) the place says it's
 * the end, so the date stands alone in the data face: "Sat, Dec 12" in the phase the learner is in,
 * "Jan 2027" or "2031" after it; a phase whose work has no place yet reads "Later" in words.
 * `labelled` names it in words: "Ends Jan 2027". An estimate is read aloud as "Ends around …".
 * `monthly` gives every phase its month and year, for a plan seen whole before it starts.
 */
export function PhaseWhen({
  className,
  labelled = false,
  monthly = false,
  phase,
}: {
  className?: string;
  labelled?: boolean;
  monthly?: boolean;
  phase: PlanPhaseView;
}) {
  const t = useExtracted();
  const phaseEnd = usePhaseEnd();
  const phaseEndSpoken = usePhaseEndSpoken();
  const formatPlanDate = useFormatPlanDate();
  const endsWords = useEndsWords();
  const { today } = usePlanScreen();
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

  const precision = monthly && end.precision === "day" ? "month" : end.precision;

  const date = formatPlanDate(end.isoDate, {
    precision,
    weekday:
      phase.state === "current" &&
      precision === "day" &&
      !isInAnotherYear({ isoDate: end.isoDate, today }),
  });

  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        labelled ? "font-sans" : "font-mono",
        className,
      )}
      data-slot="phase-when"
    >
      <span aria-hidden="true">{labelled ? endsWords(date, precision) : date}</span>
      <span className="sr-only">{phaseEndSpoken(phase)}</span>
    </span>
  );
}
