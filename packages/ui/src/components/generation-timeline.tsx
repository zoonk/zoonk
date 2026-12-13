"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "@zoonk/ui/lib/utils";
import { type GenerationTimelineStepStatus, getSegmentFills } from "./_utils/segment-fills";

function GenerationTimeline({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex w-full flex-col gap-6", className)}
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
}: React.ComponentProps<"div"> & {
  value: number;
  "aria-label": string;
  statuses: readonly GenerationTimelineStepStatus[];
  weights: readonly number[];
}) {
  const fills = getSegmentFills({ statuses, value, weights });

  return (
    <div
      className={cn("flex w-full min-w-0", className)}
      data-slot="generation-timeline-progress"
      role="progressbar"
      {...props}
    >
      <span aria-hidden="true" className="flex h-3 min-w-0 flex-1 gap-0.5">
        {fills.map((fill, index) => (
          <span
            className="bg-surface-3 rounded-meter flex min-w-0 overflow-hidden"
            data-slot="generation-timeline-segment"
            key={index}
            style={{ flexGrow: Math.max(1, weights[index] ?? 1) }}
          >
            <span
              className="bg-success rounded-meter duration-base h-full origin-left transition-transform ease-out motion-reduce:transition-none rtl:origin-right"
              style={{ transform: `scaleX(${fill})`, width: "100%" }}
            />
          </span>
        ))}
      </span>
    </div>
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

export {
  GenerationTimeline,
  GenerationTimelineDescription,
  GenerationTimelineHeader,
  GenerationTimelineProgress,
  GenerationTimelineStatus,
  GenerationTimelineTitle,
};
