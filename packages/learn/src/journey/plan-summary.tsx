"use client";

import { getLessonShare as getLessonsShare } from "@zoonk/core/view-models/syllabus/lesson-share";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { type Standing, StandingMark, StandingRings } from "../_components/standing-row";
import { useFormatProgressShare, useFormatShare } from "../_utils/percent";
import { useLevelRangeFacts } from "../language/level-test/level-test-parts";
import { LevelValue } from "../language/progress/level-value";
import { usePlanScreen } from "../plan/plan-context";
import { type PlanStatus, usePlanStatusText } from "../plan/plan-status-label";
import { PlanEndReadout, PlanMeter, READOUT_CLASS } from "./plan-top";
import { ScheduleDetails } from "./schedule-details";
import { showsPausedSchedule } from "./schedule-state";
import {
  type JourneyStanding,
  NumberSheet,
  StandingBody,
  useStandingTitle,
} from "./standing-sheet";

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
    <ListRowButton aria-haspopup="dialog" onClick={onOpen}>
      <ListRowLeading>
        <StandingMark standing={showsPaused ? "onTrack" : getStanding(status)} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>
            {showsPaused
              ? t({
                  description: "The plan's schedule while the learner has paused the goal.",
                  message: "Paused",
                })
              : statusText(status)}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <StandingRings days={days} localDate={localDate} />
        </ListRowTrailing>
      </ListRowBody>
    </ListRowButton>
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
        <PlanEndReadout />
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
