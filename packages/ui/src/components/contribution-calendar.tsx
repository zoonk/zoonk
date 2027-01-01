"use client";

import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";
import { getContributionCalendarTargetIndex } from "./_utils/contribution-calendar-keyboard";

const NO_DETAILS: readonly ChartPointDetail[] = [];

const VIEWPORT_SLOT = "contribution-calendar-viewport";

/**
 * The viewport's scroller clips what's drawn outside the grid, so the ring sits inside the day and
 * keyboard focus rings the day itself: the soft focus ring, dark only with more contrast. Its inner
 * line keeps it readable on every level's color. The grid holds it once, instead of every day of a
 * year repeating it in the page.
 */
const DAY_RING_CLASS = cn(
  "**:data-active:inset-ring-ring/50 contrast-more:**:data-active:inset-ring-foreground **:data-active:ring-background **:data-active:ring-3 **:data-active:inset-ring-2 **:data-active:ring-inset",
  "focus-visible:**:data-current:inset-ring-ring/50 contrast-more:focus-visible:**:data-current:inset-ring-foreground focus-visible:**:data-current:ring-background focus-visible:**:data-current:ring-3 focus-visible:**:data-current:inset-ring-2 focus-visible:**:data-current:ring-inset",
);

/**
 * Whole weeks fill the column up to the largest day; `recentOnPhone` keeps a phone to the last 26
 * weeks. The gap grows with the days, so a short period's larger days don't run together.
 */
const CALENDAR_SIZE_CLASS = cn(
  "@container/calendar [--calendar-gap:round(down,clamp(0.125rem,calc(15cqw/var(--calendar-shown)),0.375rem),1px)]",
  "[--calendar-shown:var(--calendar-weeks,53)] max-sm:data-recent-on-phone:[--calendar-shown:min(var(--calendar-weeks,53),26)]",
  "[--calendar-cell:clamp(0.5rem,calc((100cqw-(var(--calendar-shown)-1)*var(--calendar-gap))/var(--calendar-shown)),1.5rem)]",
);

/**
 * `details` say each day's date and value, in the days' index order. A day's tooltip stays inside the
 * viewport: above the day, or below it where that would cover the caption.
 */
export function ContributionCalendar({
  children,
  className,
  defaultIndex = 0,
  details = NO_DETAILS,
  recentOnPhone = false,
  style,
  weeks,
  ...props
}: ComponentProps<"figure"> & {
  defaultIndex?: number;
  details?: readonly ChartPointDetail[];
  /** On a phone, only the last 26 weeks, fitted to the column: its title must say so. */
  recentOnPhone?: boolean;
  weeks?: number;
}) {
  const weeksStyle: CSSPropertiesWithVariables = weeks ? { "--calendar-weeks": weeks } : {};

  return (
    <ChartInspector defaultIndex={defaultIndex} details={details}>
      <figure
        className={cn("flex min-w-0 flex-col gap-3", CALENDAR_SIZE_CLASS, className)}
        data-recent-on-phone={recentOnPhone || undefined}
        data-slot="contribution-calendar"
        style={{ ...weeksStyle, ...style }}
        {...props}
      >
        {children}
        <ChartInspectorTooltip within={`[data-slot="${VIEWPORT_SLOT}"]`} />
      </figure>
    </ChartInspector>
  );
}

export function ContributionCalendarCaption({
  children,
  className,
  ...props
}: ComponentProps<"figcaption">) {
  return (
    <figcaption
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 max-sm:flex-col max-sm:items-start",
        className,
      )}
      data-slot="contribution-calendar-caption"
      {...props}
    >
      {children}
    </figcaption>
  );
}

export function ContributionCalendarTitle({ children, className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      className={cn("text-sm leading-5 font-semibold tracking-[-0.01em]", className)}
      data-slot="contribution-calendar-title"
      {...props}
    >
      {children}
    </h2>
  );
}

/** Keep the whole month over its week, clear of its neighbors and of the faded scroll edges. */
function positionMonths(viewport: HTMLDivElement) {
  const periods = viewport.querySelectorAll<HTMLElement>(
    '[data-slot="contribution-calendar-period"]',
  );

  const grid = viewport.querySelector('[data-slot="contribution-calendar-grid"]');

  if (!grid) {
    return;
  }

  const place = () => {
    const bounds = viewport.getBoundingClientRect();
    const edge = grid.getBoundingClientRect();
    const step = Number(getComputedStyle(viewport).scrollPaddingLeft.replace("px", "")) || 0;
    const left = edge.left < bounds.left ? bounds.left + step : edge.left;
    const right = edge.right > bounds.right ? bounds.right - step : edge.right;

    const labels = Array.from(periods, (label) => ({
      label,
      week: label.parentElement?.getBoundingClientRect(),
      width: label.getBoundingClientRect().width,
    }));

    labels.reduce((end, { label, week, width }) => {
      if (!week || week.width === 0) {
        return end;
      }

      const x = Math.min(week.left, right - width);
      const fits = week.left < right && x >= left && x >= end + 4;

      label.style.visibility = fits ? "visible" : "";
      label.style.left = fits ? `${x - week.left}px` : "";

      return fits ? x + width : end;
    }, -Infinity);
  };

  const observer = new ResizeObserver(place);

  observer.observe(viewport);
  observer.observe(grid);

  for (const period of periods) {
    observer.observe(period);
  }

  viewport.addEventListener("scroll", place);

  return () => {
    observer.disconnect();
    viewport.removeEventListener("scroll", place);
  };
}

/**
 * RTL so a calendar too wide for its column even at its smallest days opens at its newest edge. The
 * side with earlier or later weeks fades by one week, the only sign on a still screen that the rest
 * is a swipe away.
 */
export function ContributionCalendarViewport({
  children,
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "scroll-fade-x ml-auto w-full min-w-0 overflow-x-auto pb-1 [--scroll-fade-x-size:calc(var(--calendar-cell)+var(--calendar-gap))]",
        className,
      )}
      data-slot={VIEWPORT_SLOT}
      dir="rtl"
      ref={(viewport) => (viewport ? positionMonths(viewport) : undefined)}
      {...props}
    >
      {children}
    </div>
  );
}

/** A physical auto margin left-aligns it inside the RTL viewport. */
export function ContributionCalendarContent({
  children,
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("mr-auto flex w-max min-w-full flex-col gap-4", className)}
      data-slot="contribution-calendar-content"
      dir="ltr"
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Name it with `aria-label`. Let the days take fractional pixels and keep both gaps whole.
 * Spreading the weeks apart makes the painted gaps alternate by a pixel.
 */
export function ContributionCalendarGrid({
  className,
  ...props
}: ComponentProps<typeof ChartInspectorPoints>) {
  return (
    <ChartInspectorPoints
      className={cn(
        "grid auto-cols-fr grid-flow-col gap-(--calendar-gap) overflow-clip rounded-none focus-visible:ring-0",
        "w-[calc(var(--calendar-shown)*(var(--calendar-cell)+var(--calendar-gap))-var(--calendar-gap))]",
        "max-sm:in-data-recent-on-phone:[&>:nth-last-child(n+27)]:hidden",
        DAY_RING_CLASS,
        className,
      )}
      data-slot="contribution-calendar-grid"
      dir="ltr"
      getTargetIndex={getContributionCalendarTargetIndex}
      {...props}
    />
  );
}

export function ContributionCalendarWeek({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("relative grid grid-rows-7 gap-(--calendar-gap) pt-5", className)}
      data-slot="contribution-calendar-week"
      {...props}
    >
      {children}
    </div>
  );
}

export function ContributionCalendarPeriod({
  children,
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-faint text-2xs invisible absolute top-0 left-0 font-mono whitespace-nowrap tabular-nums",
        className,
      )}
      data-slot="contribution-calendar-period"
      {...props}
    >
      {children}
    </span>
  );
}

export function ContributionCalendarDay({
  className,
  ...props
}: ComponentProps<typeof ChartInspectorPoint>) {
  return (
    <ChartInspectorPoint
      aria-hidden="true"
      className={cn("h-(--calendar-cell) w-full rounded-xs", className)}
      data-slot="contribution-calendar-day"
      {...props}
    />
  );
}

export function ContributionCalendarLegend({
  children,
  className,
  role = "group",
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "text-muted-foreground text-2xs flex items-center justify-end gap-1",
        className,
      )}
      data-slot="contribution-calendar-legend"
      role={role}
      {...props}
    >
      {children}
    </div>
  );
}

export function ContributionCalendarLegendLabel({
  children,
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span className={className} data-slot="contribution-calendar-legend-label" {...props}>
      {children}
    </span>
  );
}

export function ContributionCalendarLegendSwatch({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2.5 rounded-xs", className)}
      data-slot="contribution-calendar-legend-swatch"
      {...props}
    />
  );
}

export function ContributionCalendarGridSkeleton({
  className,
  ...props
}: ComponentProps<typeof Skeleton>) {
  return (
    <Skeleton
      className={cn(
        "h-[calc(1.25rem+7*var(--calendar-cell)+6*var(--calendar-gap)+0.25rem)] w-full rounded-lg",
        className,
      )}
      data-slot="contribution-calendar-grid-skeleton"
      {...props}
    />
  );
}

export function ContributionCalendarLegendSkeleton({
  className,
  ...props
}: ComponentProps<typeof Skeleton>) {
  return (
    <Skeleton
      className={cn("h-3 w-24", className)}
      data-slot="contribution-calendar-legend-skeleton"
      {...props}
    />
  );
}
