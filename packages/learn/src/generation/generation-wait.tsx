"use client";

import {
  GenerationTimeline,
  GenerationTimelineHeader,
  GenerationTimelineProgress,
  GenerationTimelineStatus,
  GenerationTimelineStep,
  GenerationTimelineStepDetail,
  GenerationTimelineStepIndicator,
  GenerationTimelineStepLabel,
  GenerationTimelineStepTime,
  GenerationTimelineSteps,
} from "@zoonk/ui/components/generation-timeline";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useTickCount } from "@zoonk/ui/hooks/use-tick-count";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { formatClock } from "../_utils/clock";
import { useAppLocale } from "../_utils/locale";
import { getDetailLine } from "./_utils/detail-line";
import { type PhaseProgress, type PhaseStatus, getPhaseProgress } from "./_utils/phase-progress";
import { type PhaseTime, getPhaseTimes } from "./_utils/phase-times";
import { type PhaseCopy } from "./generation-copy-types";
import { GenerationFailureNotice } from "./generation-failure-notice";
import { type GenerationKind, getGenerationKind } from "./generation-kinds";
import { type GenerationRun, isFollowing } from "./generation-run";
import { getActiveStepLabel } from "./generation-step-label";
import { useGenerationCopy } from "./use-generation-copy";

export { GenerationFailureNotice } from "./generation-failure-notice";

/**
 * The run's progress from 0 to 100, drifting through the running phase. Bars given the same `since`
 * show the same value, wherever on the screen they are.
 */
/**
 * The bar drifts from when the running stage started, as the run reported it, so a page loaded
 * partway through goes on from there; `since` (when the screen opened) stands in until it's known.
 */
export function useGenerationProgress({
  kind,
  run,
  since,
}: {
  kind: GenerationKind;
  run: GenerationRun;
  since?: number;
}): number {
  const progress = getPhaseProgress({ definition: getGenerationKind(kind), run });

  return useAnimatedProgress({
    active: isFollowing(run),
    estimatedMs: progress.activeMs,
    progress: progress.progress,
    since: progress.activeSince ?? since,
    target: progress.target,
  });
}

/** The bar re-renders on its own as it drifts, so the rows don't. */
function WaitProgress({
  kind,
  label,
  run,
  since,
  statuses,
  weights,
}: {
  kind: GenerationKind;
  label: string;
  run: GenerationRun;
  since?: number;
  statuses: PhaseStatus[];
  weights: number[];
}) {
  const locale = useAppLocale();
  const value = useGenerationProgress({ kind, run, since });

  return (
    <GenerationTimelineProgress
      aria-label={label}
      locale={locale}
      statuses={statuses}
      value={value}
      weights={weights}
    />
  );
}

function ActiveDetail({
  copy,
  phase,
  skillName,
}: {
  copy: PhaseCopy;
  phase: string;
  skillName?: string;
}) {
  const tick = useTickCount({ resetKey: phase });
  const line = getDetailLine({ lines: copy.lines, numbered: copy.numbered, tick });

  if (skillName) {
    return (
      <GenerationTimelineStepDetail className="truncate">{skillName}</GenerationTimelineStepDetail>
    );
  }

  return line ? (
    <GenerationTimelineStepDetail key={line}>{line}</GenerationTimelineStepDetail>
  ) : null;
}

function RunningTime({ offsetMs, startedAt }: { offsetMs: number; startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MS_PER_SECOND);
    return () => clearInterval(timer);
  }, []);

  return (
    <GenerationTimelineStepTime aria-hidden="true">
      {formatClock(Math.max(0, now - offsetMs - startedAt))}
    </GenerationTimelineStepTime>
  );
}

function PhaseTimeText({
  following,
  offsetMs,
  status,
  time,
}: {
  following: boolean;
  offsetMs?: number;
  status: PhaseStatus;
  time?: PhaseTime;
}) {
  if (!time || time.startedAt === null) {
    return null;
  }

  if (status === "completed" && time.endedAt !== null) {
    return (
      <GenerationTimelineStepTime aria-hidden="true">
        {formatClock(Math.max(0, time.endedAt - time.startedAt))}
      </GenerationTimelineStepTime>
    );
  }

  return status === "active" && following && offsetMs !== undefined ? (
    <RunningTime offsetMs={offsetMs} startedAt={time.startedAt} />
  ) : null;
}

export function PhaseStatusText({ status }: { status: PhaseStatus }) {
  const t = useExtracted();

  const text = {
    active: t("in progress"),
    completed: t("done"),
    failed: t("stopped here"),
    pending: t("not started yet"),
  }[status];

  return <span className="sr-only">{`, ${text}`}</span>;
}

function useAnnouncement({
  copy,
  doneLabel,
  progress,
  run,
  stopsInBar,
}: {
  copy: Record<string, PhaseCopy>;
  doneLabel?: string;
  progress: PhaseProgress<string>;
  run: GenerationRun;
  stopsInBar: boolean;
}): string {
  const t = useExtracted();

  if (stopsInBar) {
    return t({
      description:
        "The title of a notice over something being prepared for the learner (a lesson, a list, a map) that failed or never started. A Try again button follows.",
      message: "Something went wrong on our side",
    });
  }

  if (progress.progress === 100) {
    return (
      doneLabel ??
      t({
        description:
          "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
        id: "studyItemDone",
        message: "Done",
      })
    );
  }

  return getActiveStepLabel({ copy, progress, run }) ?? "";
}

export function GenerationWait({
  barHasMainAction,
  children,
  className,
  doneLabel,
  kind,
  retryInBar = false,
  run,
  since,
}: {
  barHasMainAction?: boolean;
  children?: React.ReactNode;
  className?: string;
  /** What the status line says once it's done, for a screen that stays then. */
  doneLabel?: string;
  kind: GenerationKind;
  /** The screen's bar offers Try again once the run stops, so the steps say where it stopped alone. */
  retryInBar?: boolean;
  run: GenerationRun;
  /** When the wait began on this device, for a screen that takes over a wait another one showed. */
  since?: number;
}) {
  const copy = useGenerationCopy(kind);
  const definition = getGenerationKind(kind);
  const progress = getPhaseProgress({ definition, run });

  const times = getPhaseTimes({
    definition,
    phases: progress.phases,
    stepTimes: run.stepTimes ?? {},
  });

  const failure = run.status === "failed" ? (run.failure ?? "generation") : null;
  const stopped = failure !== null && failure !== "connection";
  const stopsInBar = stopped && retryInBar;
  const announcement = useAnnouncement({ copy: copy.phases, doneLabel, progress, run, stopsInBar });

  return (
    <GenerationTimeline
      className={className}
      data-paused={failure === "connection" ? "" : undefined}
      data-stopped={stopped ? "" : undefined}
    >
      <GenerationTimelineHeader>
        {children}
        {!stopsInBar && (
          <WaitProgress
            kind={kind}
            label={copy.name}
            run={run}
            since={since}
            statuses={progress.phases.map((phase) => phase.status)}
            weights={progress.phases.map((phase) => phase.seconds)}
          />
        )}
      </GenerationTimelineHeader>

      <GenerationTimelineStatus>{announcement}</GenerationTimelineStatus>

      <GenerationTimelineSteps aria-label={copy.name}>
        {progress.phases.map((phase, index) => {
          const phaseText = copy.phases[phase.id];

          return (
            <GenerationTimelineStep key={phase.id} status={phase.status}>
              <GenerationTimelineStepIndicator />
              <GenerationTimelineStepLabel>
                {phaseText?.label}
                <PhaseStatusText status={phase.status} />
              </GenerationTimelineStepLabel>
              <PhaseTimeText
                following={isFollowing(run)}
                offsetMs={run.clockOffsetMs}
                status={phase.status}
                time={times[index]}
              />
              {phase.status === "active" && isFollowing(run) && phaseText && (
                <ActiveDetail
                  copy={phaseText}
                  phase={phase.id}
                  skillName={
                    phase.id === definition.steps.buildSkillGraph ? run.skillName : undefined
                  }
                />
              )}
            </GenerationTimelineStep>
          );
        })}
      </GenerationTimelineSteps>

      {/* Under the steps, where a failure moves none of them: the bar stops where it got to. */}
      {failure && !stopsInBar && (
        <GenerationFailureNotice
          barHasMainAction={barHasMainAction}
          failure={failure}
          retry={run.retry}
        />
      )}
    </GenerationTimeline>
  );
}
