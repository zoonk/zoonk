"use client";

import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";
import { getWeekGridTargetIndex } from "./_utils/week-grid-keyboard";

const NO_DETAILS: readonly ChartPointDetail[] = [];

const GRID_SLOT = "week-grid";

const SIZE_CLASS = {
  page: "[--week-grid-cell:--spacing(10)] [--week-grid-gap:--spacing(1.5)]",
  row: "[--week-grid-cell:--spacing(6)] [--week-grid-gap:--spacing(1)]",
} as const;

const ROW_CLASS = "col-span-full grid grid-cols-subgrid items-center";

/** The day the tooltip is on, and the one the arrow keys move from once the grid has focus. */
const DAY_RING_CLASS = cn(
  "**:data-active:inset-ring-ring/50 contrast-more:**:data-active:inset-ring-foreground **:data-active:inset-ring-2",
  "focus-visible:**:data-current:inset-ring-ring/50 contrast-more:focus-visible:**:data-current:inset-ring-foreground focus-visible:**:data-current:inset-ring-2",
);

/**
 * Days as a grid of weeks: a row a week, a column a weekday, the week's first date at the row's
 * start. `details` say each day's date and value in the days' index order, for the tooltip a hover
 * or the arrow keys open. `size="page"` is the grid a page leads with.
 */
export function WeekGrid({
  children,
  className,
  defaultIndex = 0,
  details = NO_DETAILS,
  size = "row",
  ...props
}: ComponentProps<"figure"> & {
  defaultIndex?: number;
  details?: readonly ChartPointDetail[];
  size?: keyof typeof SIZE_CLASS;
}) {
  return (
    <ChartInspector defaultIndex={defaultIndex} details={details}>
      <figure
        className={cn(
          "grid min-w-0 grid-cols-[auto_repeat(7,minmax(0,1fr))] gap-(--week-grid-gap)",
          SIZE_CLASS[size],
          className,
        )}
        data-slot={GRID_SLOT}
        {...props}
      >
        {children}
        <ChartInspectorTooltip within={`[data-slot="${GRID_SLOT}"]`} />
      </figure>
    </ChartInspector>
  );
}

/** The weekdays' letters over their columns. */
export function WeekGridHead({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        ROW_CLASS,
        "text-faint text-2xs pb-0.5 text-center font-mono uppercase",
        className,
      )}
      data-slot="week-grid-head"
      {...props}
    >
      <span />
      {children}
    </div>
  );
}

/** Name it with `aria-label`. */
export function WeekGridWeeks({
  className,
  ...props
}: ComponentProps<typeof ChartInspectorPoints>) {
  return (
    <ChartInspectorPoints
      className={cn(
        ROW_CLASS,
        "gap-y-(--week-grid-gap) rounded-md focus-visible:ring-0",
        DAY_RING_CLASS,
        className,
      )}
      data-slot="week-grid-weeks"
      getTargetIndex={getWeekGridTargetIndex}
      {...props}
    />
  );
}

/** A week's row; `label` is its first date, at the row's start. */
export function WeekGridWeek({
  children,
  className,
  label,
  ...props
}: ComponentProps<"div"> & { label: string }) {
  return (
    <div className={cn(ROW_CLASS, className)} data-slot="week-grid-week" {...props}>
      <span
        aria-hidden="true"
        className="text-faint text-2xs pe-1.5 font-mono whitespace-nowrap tabular-nums"
      >
        {label}
      </span>
      {children}
    </div>
  );
}

/** A day; its `className` is its level's color. `today` outlines it. */
export function WeekGridDay({
  className,
  today = false,
  ...props
}: ComponentProps<typeof ChartInspectorPoint> & { today?: boolean }) {
  return (
    <ChartInspectorPoint
      aria-hidden="true"
      className={cn(
        "h-(--week-grid-cell) rounded-md",
        today && "outline-foreground outline-2 outline-offset-1",
        className,
      )}
      data-slot="week-grid-day"
      data-today={today || undefined}
      {...props}
    />
  );
}
