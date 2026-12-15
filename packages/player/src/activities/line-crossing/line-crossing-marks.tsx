"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { ActivityPlotGridY, usePlotScales } from "../_components/activity-plot";
import { ActivityPlotAxisX } from "../_components/activity-plot-axis";
import { DRAWING_LABEL_HALO, measureDrawingLabel } from "../_utils/drawing-label";
import { type LabelBox, type LabelSize } from "./line-crossing-labels";
import { type ChartDomain, type Line, type Point, visibleSegment } from "./line-crossing-model";

const DOT_RADIUS = 6;

export function LineMark({
  className,
  domain,
  isDashed,
  line,
}: {
  className: string;
  domain: ChartDomain;
  isDashed?: boolean;
  line: Line;
}) {
  const { x, y } = usePlotScales();
  const { from, to } = visibleSegment(line, domain);

  return (
    <path
      aria-hidden="true"
      className={cn("fill-none", className)}
      d={`M${x.toPixel(from.x)} ${y.toPixel(from.y)} L${x.toPixel(to.x)} ${y.toPixel(to.y)}`}
      strokeDasharray={isDashed ? "5 5" : undefined}
      strokeLinecap="round"
      strokeWidth={isDashed ? 2 : 3}
    />
  );
}

export type LineLabelMetrics = LabelSize & { left: number; top: number };

export function LineLabel({
  box,
  className,
  label,
  onMeasure,
  metrics,
}: {
  box: LabelBox | null;
  className: string;
  label: string;
  metrics: LineLabelMetrics | undefined;
  onMeasure: (size: LineLabelMetrics) => void;
}) {
  const ref = useRef<SVGTextElement>(null);
  const measured = useEffectEvent(onMeasure);
  const last = useRef<LineLabelMetrics>(undefined);

  useLayoutEffect(() => {
    const node = ref.current;

    if (!node) {
      return;
    }

    const measure = () => {
      const size = measureDrawingLabel({ element: node });

      if (size.height === 0) {
        return;
      }

      const next = {
        height: size.height,
        left: size.offsetX - size.width / 2,
        top: size.offsetY - size.height / 2,
        width: size.width,
      };

      const previous = last.current;

      if (
        previous?.height === next.height &&
        previous.width === next.width &&
        previous.left === next.left &&
        previous.top === next.top
      ) {
        return;
      }

      last.current = next;
      measured(next);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    document.fonts.addEventListener("loadingdone", measure);

    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Same-size translations can change ink bearings without resizing the observed box.
  }, [label]);

  return (
    <text
      aria-hidden="true"
      className={cn("fill-current font-semibold", DRAWING_LABEL_HALO, className)}
      dominantBaseline="central"
      ref={ref}
      visibility={box ? undefined : "hidden"}
      x={box && metrics ? box.left - metrics.left : 0}
      y={box && metrics ? box.top - metrics.top : 0}
    >
      {label}
    </text>
  );
}

export function crossingGuides(point: Point, left: number, bottom: number) {
  return [
    { from: { x: left, y: point.y }, to: point },
    { from: point, to: { x: point.x, y: bottom } },
  ] as const;
}

export function CrossingGuide({ point }: { point: Point }) {
  const { x, y } = usePlotScales();

  const [horizontal, vertical] = crossingGuides(
    { x: x.toPixel(point.x), y: y.toPixel(point.y) },
    x.range[0],
    y.range[0],
  );

  return (
    <path
      aria-hidden="true"
      className="stroke-foreground/60 fill-none"
      d={`M${horizontal.from.x} ${horizontal.from.y} H${horizontal.to.x} V${vertical.to.y}`}
      strokeDasharray="3 3"
      strokeWidth={1.5}
    />
  );
}

export function CrossingDot({ isBefore, point }: { isBefore: boolean; point: Point }) {
  const { x, y } = usePlotScales();

  return (
    <circle
      aria-hidden="true"
      className={cn(
        "pointer-events-none",
        isBefore ? "fill-background stroke-muted-foreground" : "fill-foreground stroke-background",
      )}
      cx={x.toPixel(point.x)}
      cy={y.toPixel(point.y)}
      r={DOT_RADIUS}
      strokeWidth={2}
    />
  );
}

export const CROSSING_RADIUS = DOT_RADIUS + 1;

const GUIDE_GAP = 0.12;

function guideTicks({
  ticks,
  value,
  span,
}: {
  ticks: readonly number[];
  value: number;
  span: number;
}) {
  return [...ticks.filter((tick) => Math.abs(tick - value) >= span * GUIDE_GAP), value].toSorted(
    (a, b) => a - b,
  );
}

export function Axes({
  crossing,
  units,
  xTicks,
  yTicks,
}: {
  crossing: Point;
  units: { x?: string; y?: string };
  xTicks: readonly number[];
  yTicks: readonly number[];
}) {
  const format = useFormatNumber();
  const { x, y } = usePlotScales();
  const [left, right] = x.range;
  const [bottom, top] = y.range;
  const xs = guideTicks({ span: x.domain[1] - x.domain[0], ticks: xTicks, value: crossing.x });
  const ys = guideTicks({ span: y.domain[1] - y.domain[0], ticks: yTicks, value: crossing.y });

  return (
    <g aria-hidden="true">
      <ActivityPlotGridY format={(value) => format(value, { unit: units.y })} ticks={ys} />
      <ActivityPlotAxisX
        format={(value) => format(value, { unit: units.x })}
        ticks={xs}
        fallbackTicks={[[crossing.x]]}
      />
      <path
        className="stroke-foreground/40 fill-none"
        d={`M${left} ${top} V${bottom} H${right}`}
        strokeWidth={1.5}
      />
    </g>
  );
}

export function ClipArea({ id }: { id: string }) {
  const { x, y } = usePlotScales();

  return (
    <defs>
      <clipPath id={id}>
        <rect
          height={y.range[0] - y.range[1]}
          width={x.range[1] - x.range[0]}
          x={x.range[0]}
          y={y.range[1]}
        />
      </clipPath>
    </defs>
  );
}
