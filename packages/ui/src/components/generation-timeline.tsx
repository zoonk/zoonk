"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { ProgressRoot, type ProgressRootProps, ProgressValue } from "@zoonk/ui/components/progress";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CirclePauseIcon } from "lucide-react";
import { type GenerationTimelineStepStatus, getSegmentFills } from "./_utils/segment-fills";

/**
 * `data-paused` (a lost connection) stops the rows' working animations; their statuses stay.
 * `data-stopped` (the run stopped) draws the steps after the stopped one dashed, as never reached.
 */
function GenerationTimeline({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("group/generation-timeline flex w-full flex-col gap-6", className)}
      data-slot="generation-timeline"
      {...props}
    />
  );
}

function GenerationTimelineHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-3", className)}
      data-slot="generation-timeline-header"
      {...props}
    />
  );
}

function GenerationTimelineTitle({ className, render, ...props }: useRender.ComponentProps<"h1">) {
  return useRender({
    defaultTagName: "h1",
    props: mergeProps<"h1">({ className: cn("text-title wrap-break-word", className) }, props),
    render,
    state: { slot: "generation-timeline-title" },
  });
}

function GenerationTimelineDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("text-muted-foreground text-sm", className)}
      data-slot="generation-timeline-description"
      {...props}
    />
  );
}

/** One part per step, sized by `weights` and filled by the step's own status (`statuses`). */
function GenerationTimelineProgress({
  className,
  statuses,
  value,
  weights,
  ...props
}: ProgressRootProps & {
  "aria-label": string;
  statuses: readonly GenerationTimelineStepStatus[];
  weights: readonly number[];
}) {
  const fills = getSegmentFills({ statuses, value: value ?? 0, weights });

  return (
    <ProgressRoot
      className={cn("flex-nowrap items-center gap-3", className)}
      data-slot="generation-timeline-progress"
      value={value}
      {...props}
    >
      <span aria-hidden="true" className="flex h-1.5 min-w-0 flex-1 gap-0.5">
        {fills.map((fill, index) => (
          <span
            className="bg-surface-3 rounded-meter flex min-w-0 overflow-hidden"
            data-slot="generation-timeline-segment"
            key={index}
            style={{ flexGrow: Math.max(1, weights[index] ?? 1) }}
          >
            <span
              className="bg-success rounded-meter h-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
              style={{ width: `${fill * 100}%` }}
            />
          </span>
        ))}
      </span>

      <ProgressValue className="text-muted-foreground ml-0 min-w-[4ch] text-right font-mono text-xs tabular-nums" />
    </ProgressRoot>
  );
}

function GenerationTimelineStatus({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("sr-only", className)}
      data-slot="generation-timeline-status"
      role="status"
      {...props}
    />
  );
}

function GenerationTimelineSteps({ className, ...props }: React.ComponentProps<"ol">) {
  return (
    <ol
      className={cn("flex flex-col gap-2.5", className)}
      data-slot="generation-timeline-steps"
      {...props}
    />
  );
}

function GenerationTimelineStep({
  className,
  status,
  ...props
}: React.ComponentProps<"li"> & { status: GenerationTimelineStepStatus }) {
  return (
    <li
      aria-current={status === "active" ? "step" : undefined}
      className={cn(
        "group/generation-timeline-step grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 has-data-[slot=generation-timeline-step-time]:grid-cols-[1rem_minmax(0,1fr)_auto]",
        className,
      )}
      data-slot="generation-timeline-step"
      data-status={status}
      {...props}
    />
  );
}

function GenerationTimelineStepIndicator({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn("row-span-2 flex h-5 items-center justify-center", className)}
      data-slot="generation-timeline-step-indicator"
      {...props}
    >
      {/* One small mark in every state: the ring, the dot, the check and the pause where it stopped. */}
      <span className="ring-faint group-data-stopped/generation-timeline:border-faint size-2.5 rounded-full ring-1 ring-inset group-data-stopped/generation-timeline:size-3.5 group-data-stopped/generation-timeline:border group-data-stopped/generation-timeline:border-dashed group-data-stopped/generation-timeline:ring-0 group-data-[status=active]/generation-timeline-step:hidden group-data-[status=completed]/generation-timeline-step:hidden group-data-[status=failed]/generation-timeline-step:hidden" />
      <span className="bg-foreground hidden size-2.5 rounded-full group-data-[status=active]/generation-timeline-step:block" />
      <CheckIcon className="text-success hidden size-4 group-data-[status=completed]/generation-timeline-step:block" />
      <CirclePauseIcon className="text-warning-text hidden size-4 group-data-[status=failed]/generation-timeline-step:block" />
    </span>
  );
}

function GenerationTimelineStepLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground col-start-2 text-sm leading-5",
        "group-data-[status=active]/generation-timeline-step:text-foreground group-data-[status=active]/generation-timeline-step:shimmer group-data-paused/generation-timeline:shimmer-none group-data-[status=active]/generation-timeline-step:font-medium",
        "group-data-[status=failed]/generation-timeline-step:text-foreground group-data-[status=failed]/generation-timeline-step:font-medium",
        className,
      )}
      data-slot="generation-timeline-step-label"
      {...props}
    />
  );
}

function GenerationTimelineStepDetail({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground col-start-2 hidden text-xs group-data-[status=active]/generation-timeline-step:block",
        className,
      )}
      data-slot="generation-timeline-step-detail"
      {...props}
    />
  );
}

function GenerationTimelineStepTime({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground col-start-3 row-start-1 font-mono text-xs leading-5 tabular-nums",
        className,
      )}
      data-slot="generation-timeline-step-time"
      {...props}
    />
  );
}

export {
  GenerationTimeline,
  GenerationTimelineDescription,
  GenerationTimelineHeader,
  GenerationTimelineProgress,
  GenerationTimelineStatus,
  GenerationTimelineStep,
  GenerationTimelineStepDetail,
  GenerationTimelineStepIndicator,
  GenerationTimelineStepLabel,
  GenerationTimelineStepTime,
  GenerationTimelineSteps,
  GenerationTimelineTitle,
};
