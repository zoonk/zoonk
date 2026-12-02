"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { getLessonShare as getLessonsShare } from "@zoonk/core/view-models/syllabus/lesson-share";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MonthYear } from "../_components/finish-readout";
import { type PhasePart, PhasesMeter } from "../_components/phases-meter";
import { type Standing, StandingRow } from "../_components/standing-row";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useFormatProgressShare, useFormatShare } from "../_utils/percent";
import { useLevelRangeFacts } from "../language/level-test/level-test-parts";
import { LevelValue } from "../language/progress/level-value";
import { getPhaseWeight } from "../plan/phase-weight";
import { usePlanScreen } from "../plan/plan-context";
import { type PlanStatus, usePlanStatusText } from "../plan/plan-status-label";
import { usePhaseRowName } from "./path-phase-row";
import { ScheduleDetails } from "./schedule-details";
import { getPlanDaysLeft, showsPausedSchedule } from "./schedule-state";
import {
  type JourneyStanding,
  NumberSheet,
  StandingBody,
  useStandingTitle,
} from "./standing-sheet";
import { getLessonShare, useRoadmapFinish } from "./use-roadmap";

const READOUT_CLASS = "text-readout text-4xl leading-none";

/** How far: "3% done", "14% prepared", or a language's level "A1 → B1+". Opens what it counts. */
function StandingReadout({ onOpen, standing }: { onOpen: () => void; standing: JourneyStanding }) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const formatProgressShare = useFormatProgressShare();
  const formatRanges = useLevelRangeFacts();
  const { placementTest } = usePlanScreen().plan;

  const readout = (() => {
    if (standing.kind === "preparation" && standing.forExam) {
      return (
        <BigQuantity>
          {t({
            description: 'The exam preparation readout. {percent} is like "14%".',
            message: "{percent} prepared",
            values: { percent: formatShare(standing.preparation.value) },
          })}
        </BigQuantity>
      );
    }

    if (standing.kind === "preparation") {
      const share = getLessonsShare(standing.lessons ?? { done: 0, known: 0, total: 0 });

      return (
        <BigQuantity>
          {t({
            description: 'How much of the plan is done. {percent} is like "3%".',
            message: "{percent} done",
            values: { percent: formatProgressShare(share) },
          })}
        </BigQuantity>
      );
    }

    const result = placementTest?.kind === "language" ? placementTest.result : null;
    const ranges = result ? formatRanges(result.ranges) : [];
    const { level } = standing.language;

    if (ranges.length > 0) {
      return <span className="text-2xl">{ranges.join(" · ")}</span>;
    }

    return (
      <LevelValue label={level?.label ?? t("Not tested yet")} target={level?.target ?? null} />
    );
  })();

  return (
    <button
      aria-haspopup="dialog"
      className="hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -m-2 min-w-0 rounded-lg p-2 text-left transition-colors outline-none focus-visible:ring-[3px]"
      data-slot="plan-standing-readout"
      onClick={onOpen}
      type="button"
    >
      <span className={READOUT_CLASS}>{readout}</span>
    </button>
  );
}

/** Until when: the days left to a date the learner or the exam set, else the month the plan finishes. */
function EndReadout() {
  const t = useExtracted();
  const { goal, paused = false, plan, today } = usePlanScreen();
  const finish = useRoadmapFinish();
  const { targetDate, targetDateEstimated } = plan.schedule;
  const exam = goal.kind === "exam";
  const days = getPlanDaysLeft({ exam, paused, targetDate, today });

  if (days !== null && (exam || !targetDateEstimated)) {
    return (
      <span className={cn(READOUT_CLASS, "shrink-0")} data-slot="plan-end-readout">
        <BigQuantity>
          {t("{days, plural, =0 {Today} one {# day left} other {# days left}}", { days })}
        </BigQuantity>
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
      <span className={READOUT_CLASS}>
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

/** The exam's day under the meter's end, in full: it's a fixed day, not an estimate. */
function ExamDayLabel() {
  const formatDate = useFormatIsoDate();
  const finish = useRoadmapFinish();

  return finish ? (
    <span className="font-mono tabular-nums">
      {formatDate(finish.isoDate, "row", { year: "always" })}
    </span>
  ) : null;
}

/**
 * The phases as one meter, each as wide as its days. For an exam it's the door to the whole path:
 * the current phase's name and the exam's day under it.
 */
function PlanMeter({ onOpen }: { onOpen: (() => void) | null }) {
  const t = useExtracted();
  const phaseRowName = usePhaseRowName();
  const { current, parts } = usePhaseParts();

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
      className="hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -mx-2.5 mt-1 flex min-h-11 flex-col gap-2 rounded-lg px-2.5 py-2 text-left transition-colors outline-none focus-visible:ring-[3px]"
      data-slot="plan-meter"
      onClick={onOpen}
      type="button"
    >
      <span className="sr-only">{t("Your path")}</span>
      {meter}
      <span className="text-muted-foreground flex w-full items-center justify-between gap-3 text-xs">
        <span className="text-foreground min-w-0 truncate font-medium">
          {current && phaseRowName(current)}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <ExamDayLabel />
          <RowChevron />
        </span>
      </span>
    </button>
  );
}

function getStanding(status: PlanStatus): Standing {
  if (status.kind === "ahead") {
    return "ahead";
  }

  return status.kind === "behind" || status.kind === "needsAdjusting" || status.kind === "pastDate"
    ? "behind"
    : "onTrack";
}

/** Where the learner stands against the plan's dates, over this week's rings; it opens the week. */
function PlanStanding({ onOpen, status }: { onOpen: () => void; status: PlanStatus }) {
  const t = useExtracted();
  const statusText = usePlanStatusText();
  const { paused = false, plan } = usePlanScreen();
  const days = plan.week.days.map((day) => ({ ...day.study, date: isoDateToUtc(day.study.date) }));
  const localDate = days.find((day) => day.isToday)?.date ?? isoDateToUtc(plan.week.startDate);
  const showsPaused = showsPausedSchedule({ paused, status });

  return (
    <StandingRow
      aria-haspopup="dialog"
      days={days}
      localDate={localDate}
      onClick={onOpen}
      standing={showsPaused ? "onTrack" : getStanding(status)}
    >
      {showsPaused
        ? t({
            description: "The plan's schedule while the learner has paused the goal.",
            message: "Paused",
          })
        : statusText(status)}
    </StandingRow>
  );
}

/**
 * The Plan's top: how far and until when as two readouts over the phases meter, and where the
 * learner stands as one row. Each opens what it sums up.
 */
export function PlanSummary({
  className,
  examHref,
  logbookHref,
  onAdjust,
  onOpenPath,
  standing,
  suggestion,
}: {
  className?: string;
  examHref: string | null;
  logbookHref: string | null;
  onAdjust: () => void;
  onOpenPath: (() => void) | null;
  standing: JourneyStanding | null;
  /** What the plan suggests now, above where the learner stands, as the first thing to answer. */
  suggestion?: React.ReactNode;
}) {
  const t = useExtracted();
  const { paused = false, plan } = usePlanScreen();
  const [open, setOpen] = useState<"schedule" | "standing" | null>(null);
  const title = useStandingTitle(standing);

  // A paused goal says so even before its plan has anything to pace.
  const status = plan.status ?? (paused ? { kind: "onTrack" as const } : null);

  const sheetChange = (sheet: "schedule" | "standing") => (next: boolean) =>
    setOpen(next ? sheet : null);

  return (
    <section
      aria-label={t("Your plan at a glance")}
      className={cn("flex flex-col", className)}
      data-slot="plan-summary"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        {standing && <StandingReadout onOpen={() => setOpen("standing")} standing={standing} />}
        <EndReadout />
      </div>

      {!paused && <PlanMeter onOpen={onOpenPath} />}

      {suggestion && <div className="mt-4 empty:hidden">{suggestion}</div>}

      {status && (
        <div className="mt-4">
          <PlanStanding onOpen={() => setOpen("schedule")} status={status} />
        </div>
      )}

      {standing && title && (
        <NumberSheet
          onOpenChange={sheetChange("standing")}
          open={open === "standing"}
          title={title}
        >
          <StandingBody examHref={examHref} standing={standing} />
        </NumberSheet>
      )}

      {status && (
        <NumberSheet
          onOpenChange={sheetChange("schedule")}
          open={open === "schedule"}
          title={t("Your schedule")}
        >
          <ScheduleDetails
            logbookHref={logbookHref}
            onAdjust={() => {
              setOpen(null);
              onAdjust();
            }}
            paused={paused}
            status={status}
          />
        </NumberSheet>
      )}
    </section>
  );
}
