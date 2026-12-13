"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  GenerationTimeline,
  GenerationTimelineHeader,
  GenerationTimelineProgress,
  GenerationTimelineStatus,
} from "@zoonk/ui/components/generation-timeline";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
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

export function WaitMeter({
  label,
  step,
  value,
  weights,
  statuses,
  done,
}: {
  label: string;
  step: string | null;
  value: number;
  weights: number[];
  statuses: PhaseStatus[];
  done: boolean;
}) {
  const locale = useAppLocale();
  const t = useExtracted();
  const remaining = sumOf(weights) * (1 - value / 100);

  const time =
    remaining < ESTIMATE_STEP_SECONDS || done
      ? null
      : t("About {time} left", {
          time: formatDuration({
            locale,
            totalSeconds: Math.round(remaining / ESTIMATE_STEP_SECONDS) * ESTIMATE_STEP_SECONDS,
          }),
        });

  return (
    <div className="flex flex-col gap-3">
      <GenerationTimelineProgress
        aria-label={label}
        statuses={statuses}
        value={value}
        weights={weights}
      />
      {(step || time) && (
        <div className="text-muted-foreground flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
          {step && <span data-slot="generation-activity">{step}</span>}
          {time && <span className="ms-auto tabular-nums">{time}</span>}
        </div>
      )}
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

export function GenerationWaitAction({ run }: { run: GenerationRun }) {
  const t = useExtracted();

  if (run.status !== "failed" || !run.retry) {
    return null;
  }

  return (
    <TaskActions>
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
  const t = useExtracted();
  const failure = run.status === "failed" ? (run.failure ?? "generation") : null;
  const stoppedPlan = kind === "curriculum" && failure && failure !== "connection" && children;

  return (
    <GenerationTimeline
      className={className}
      data-paused={failure === "connection" ? "" : undefined}
      data-stopped={failure && failure !== "connection" ? "" : undefined}
    >
      {stoppedPlan && (
        <>
          <div role="alert">{children}</div>
          {!retryInBar && run.retry && (
            <Button className="w-full sm:w-fit" onClick={run.retry} size="xl" variant="outline">
              {t("Try again")}
            </Button>
          )}
        </>
      )}
      {failure && !stoppedPlan && (
        <GenerationFailureNotice
          barHasMainAction={barHasMainAction}
          failure={failure}
          retry={retryInBar ? undefined : run.retry}
        />
      )}
      {!failure && (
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
