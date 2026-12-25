"use client";

import {
  GenerationTimeline,
  GenerationTimelineHeader,
  GenerationTimelineProgress,
  GenerationTimelineStatus,
} from "@zoonk/ui/components/generation-timeline";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { cn } from "@zoonk/ui/lib/utils";
import { formatDuration } from "@zoonk/utils/duration";
import { sumOf } from "@zoonk/utils/number";
import { useExtracted } from "next-intl";
import { TaskActions } from "../_components/task-layout";
import { useAppLocale } from "../_utils/locale";
import { TaskMainButton } from "../shell/task-frame";
import { type PhaseStatus, getPhaseProgress } from "./_utils/phase-progress";
import { GenerationFailureNotice } from "./generation-failure-notice";
import { type GenerationKind, getGenerationKind } from "./generation-kinds";
import { type GenerationRun, isFollowing } from "./generation-run";
import { getActiveStepLabel } from "./generation-step-label";
import { useGenerationCopy } from "./use-generation-copy";

export { GenerationFailureNotice } from "./generation-failure-notice";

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

const ESTIMATE_STEP_SECONDS = 15;

/**
 * About how long a run has left, in steps of 15 seconds, on its own and in words; nothing once it's
 * done or nearly.
 */
export function useTimeLeft({
  done,
  value,
  weights,
}: {
  done: boolean;
  value: number;
  weights: number[];
}): { duration: string; words: string } | null {
  const locale = useAppLocale();
  const t = useExtracted();
  const remaining = sumOf(weights) * (1 - value / 100);

  if (remaining < ESTIMATE_STEP_SECONDS || done) {
    return null;
  }

  const duration = formatDuration({
    locale,
    totalSeconds: Math.round(remaining / ESTIMATE_STEP_SECONDS) * ESTIMATE_STEP_SECONDS,
  });

  return { duration, words: t("About {time} left", { time: duration }) };
}

/** The step a run is on, shimmering while it runs. */
export function WaitStep({
  children,
  className,
  done,
}: {
  children: string;
  className?: string;
  done: boolean;
}) {
  return (
    <span className={cn(!done && "shimmer", className)} data-slot="generation-activity">
      {children}
    </span>
  );
}

/** The labels under a run's bar: the step it's on over about how long is left. */
function WaitLine({
  done,
  step,
  time,
}: {
  done: boolean;
  step: string | null;
  time: string | null;
}) {
  if (!step && !time) {
    return null;
  }

  return (
    <div className="flex flex-col gap-0.5 text-sm" data-slot="wait-line">
      {step && <WaitStep done={done}>{step}</WaitStep>}
      {time && <span className="text-muted-foreground tabular-nums">{time}</span>}
    </div>
  );
}

/** A followed run as it goes: its bar over the step it's on and about how long is left. */
export function WaitMeter({
  className,
  compact = false,
  done,
  label,
  statuses,
  step,
  value,
  weights,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** The app's 6px meter, for a wait in a note. */
  compact?: boolean;
  done: boolean;
  label: string;
  statuses: PhaseStatus[];
  step: string | null;
  value: number;
  weights: number[];
}) {
  const time = useTimeLeft({ done, value, weights });

  return (
    <div className={cn("flex flex-col", compact ? "gap-2" : "gap-3", className)} {...props}>
      <GenerationTimelineProgress
        aria-label={label}
        className={cn(compact && "*:h-1.5")}
        statuses={statuses}
        value={value}
        weights={weights}
      />
      <WaitLine done={done} step={step} time={time?.words ?? null} />
    </div>
  );
}

function RunningWait({
  kind,
  run,
  since,
  doneLabel,
  hasHeading,
}: {
  kind: GenerationKind;
  run: GenerationRun;
  since?: number;
  doneLabel?: string;
  hasHeading: boolean;
}) {
  const t = useExtracted();
  const copy = useGenerationCopy(kind);
  const definition = getGenerationKind(kind);
  const progress = getPhaseProgress({ definition, run });
  const value = useGenerationProgress({ kind, run, since });
  const done = progress.progress === 100;
  const active = getActiveStepLabel({ copy: copy.phases, progress, run });

  const ready =
    doneLabel ??
    t({
      description:
        "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
      id: "studyItemDone",
      message: "Done",
    });

  const status = done ? ready : (active ?? copy.name);

  return (
    <>
      <WaitMeter
        label={copy.name}
        step={hasHeading && (done || status === copy.name) ? null : status}
        value={value}
        done={done}
        statuses={progress.phases.map((phase) => phase.status)}
        weights={progress.phases.map((phase) => phase.seconds)}
      />
      <GenerationTimelineStatus>{status}</GenerationTimelineStatus>
    </>
  );
}

export function GenerationWaitAction({
  run,
  secondary,
}: {
  run: GenerationRun;
  secondary?: React.ReactNode;
}) {
  const t = useExtracted();

  if (run.status !== "failed" || !run.retry) {
    return null;
  }

  return (
    <TaskActions secondary={secondary}>
      <TaskMainButton onClick={run.retry}>
        {run.failure === "connection" ? t("Reconnect") : t("Try again")}
      </TaskMainButton>
    </TaskActions>
  );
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
  /** The screen owns the retry action. */
  retryInBar?: boolean;
  run: GenerationRun;
  /** When the wait began on this device, for a screen that takes over a wait another one showed. */
  since?: number;
}) {
  const failure = run.status === "failed" ? (run.failure ?? "generation") : null;
  const stoppedPlan = kind === "curriculum" && failure !== "connection";

  return (
    <GenerationTimeline
      className={className}
      data-paused={failure === "connection" ? "" : undefined}
      data-stopped={failure && failure !== "connection" ? "" : undefined}
    >
      {failure ? (
        <GenerationFailureNotice
          standalone={kind !== "lesson"}
          barHasMainAction={barHasMainAction}
          failure={failure}
          retry={retryInBar ? undefined : run.retry}
        >
          {stoppedPlan ? children : null}
        </GenerationFailureNotice>
      ) : (
        <GenerationTimelineHeader>
          {children}
          <RunningWait
            kind={kind}
            run={run}
            since={since}
            doneLabel={doneLabel}
            hasHeading={Boolean(children)}
          />
        </GenerationTimelineHeader>
      )}
    </GenerationTimeline>
  );
}
