"use client";

import { type PlotPoint } from "@zoonk/core/library/activities/expression/sample-formula";
import { type NumericDomain } from "@zoonk/utils/plot-scale";
import {
  type LabelBox,
  estimatedLabelWidth,
  touchesBox,
  touchesSegment,
} from "../_utils/drawing-label";
import {
  ActivityPlot,
  ActivityPlotArea,
  ActivityPlotDot,
  ActivityPlotGridY,
  ActivityPlotGuide,
  ActivityPlotLine,
  fitPlotHeight,
  usePlotScales,
} from "./activity-plot";
import { ActivityPlotAxisX } from "./activity-plot-axis";

const PLOT_HEIGHT = 168;
const MIN_PLOT_HEIGHT = 120;
const TOP_ROOM = 28;
const MARK_RADIUS = 4.5;
const EXPECTED_RADIUS = 7;
const LABEL_SPACING = 4;
const LABEL_GAP = EXPECTED_RADIUS + LABEL_SPACING;
const LABEL_HALO = 3;
const LABEL_HEIGHT = 12;
const MIN_DELTA_PIXELS = 12;

type Mark = PlotPoint & { label: string };
type Curve = { points: readonly PlotPoint[]; y: number | null };

const POINT_TONE = {
  right: { dot: "fill-success-text", guide: "stroke-success-text/40" },
  wrong: { dot: "fill-destructive-text", guide: "stroke-destructive-text/40" },
} as const;

type Tone = keyof typeof POINT_TONE;

function changeMark({
  before,
  label,
  now,
  toPixel,
  x,
}: {
  before: number | null | undefined;
  label: string | null;
  now: number | null;
  toPixel: (value: number) => number;
  x: number;
}) {
  if (before === null || before === undefined || now === null || !label) {
    return null;
  }

  const from = toPixel(before);
  const to = toPixel(now);

  return Math.abs(from - to) < MIN_DELTA_PIXELS
    ? null
    : { from, label, to, x, y: Math.max(before, now) };
}

function FormulaMarks({
  baseline,
  compare,
  current,
  deltaLabel,
  expected,
  x,
}: {
  baseline: Curve | null;
  compare: Mark | null;
  current: Curve;
  deltaLabel: string | null;
  expected: Mark | null;
  x: number;
}) {
  const scales = usePlotScales();

  const pixel = (point: PlotPoint) => ({
    x: scales.x.toPixel(point.x),
    y: scales.y.toPixel(point.y),
  });

  const change = changeMark({
    before: baseline?.y,
    label: deltaLabel,
    now: current.y,
    toPixel: scales.y.toPixel,
    x,
  });

  const primary = expected ?? change;
  const comparison = compare && compare.x !== x && compare.x !== expected?.x ? compare : null;

  if (!primary && !comparison) {
    return null;
  }

  const segments = [current.points, baseline?.points ?? []].flatMap((curve) =>
    curve
      .slice(1)
      .map((point, index) => ({ from: pixel(curve[index] ?? point), to: pixel(point) })),
  );

  const [left, right] = scales.x.range;
  const [bottom] = scales.y.range;
  const halfHeight = LABEL_HEIGHT / 2;

  function place(mark: Mark, previous?: LabelBox | null): LabelBox {
    const point = pixel(mark);
    const width = estimatedLabelWidth(mark.label);
    const start = Math.max(left, Math.min(point.x - width / 2, right - width));

    const box = (at: number, top: number) => ({
      bottom: top + LABEL_HEIGHT,
      left: at,
      right: at + width,
      top,
    });

    const candidates = Array.from({ length: Math.ceil(bottom / halfHeight) }, (_, index) =>
      box(start, Math.max(0, point.y - LABEL_GAP - LABEL_HEIGHT - index * halfHeight)),
    );

    const clear = candidates.find(
      (candidate) =>
        (!previous || !touchesBox(candidate, previous, LABEL_SPACING)) &&
        segments.every((segment) => !touchesSegment(candidate, segment, LABEL_GAP)),
    );

    if (clear || !previous) {
      return clear ?? box(start, 0);
    }

    return box(
      previous.right + previous.left < left + right
        ? previous.right + LABEL_SPACING
        : previous.left - width - LABEL_SPACING,
      0,
    );
  }

  const first = primary && place(primary);
  const second = comparison && place(comparison, first);

  return (
    <g aria-hidden="true">
      {change && (
        <path
          className="stroke-viz-highlight fill-none"
          d={`M${scales.x.toPixel(x)} ${change.from} V${change.to}`}
          strokeDasharray="3 3"
          strokeWidth={1.5}
        />
      )}
      {primary && first && (
        <MarkLabel
          box={first}
          color={expected ? "fill-success-text" : "fill-viz-highlight-text"}
          label={primary.label}
        />
      )}
      {comparison && second && (
        <MarkLabel box={second} color="fill-viz-accent-text" label={comparison.label} />
      )}
    </g>
  );
}

function MarkLabel({ box, color, label }: { box: LabelBox; color: string; label: string }) {
  return (
    <text
      className={`${color} stroke-background text-xs font-semibold tabular-nums [paint-order:stroke]`}
      dominantBaseline="central"
      strokeWidth={LABEL_HALO}
      textAnchor="middle"
      x={(box.left + box.right) / 2}
      y={(box.top + box.bottom) / 2}
    >
      {label}
    </text>
  );
}

function LearnerPoint({ tone, x, y }: { tone?: Tone | null; x: number; y: number }) {
  const colors = tone ? POINT_TONE[tone] : null;

  return (
    <>
      <ActivityPlotGuide className={colors?.guide} x={x} y={y} />
      <ActivityPlotDot className={colors?.dot} x={x} y={y} />
    </>
  );
}

function GoalLine({ label, y: value }: { label: string; y: number }) {
  const { x, y } = usePlotScales();
  const [left, right] = x.range;
  const at = y.toPixel(value);

  return (
    <g aria-hidden="true" data-slot="goal-line">
      <path
        className="stroke-viz-highlight fill-none"
        d={`M${left} ${at} H${right}`}
        strokeDasharray="6 4"
        strokeWidth={2}
      />
      <text
        className="fill-viz-highlight-text stroke-background text-xs font-semibold tabular-nums [paint-order:stroke]"
        strokeWidth={LABEL_HALO}
        x={left + LABEL_SPACING}
        y={at - LABEL_SPACING * 2}
      >
        {label}
      </text>
    </g>
  );
}

export function ActivityFormulaChart({
  baseline,
  compact = false,
  compare = null,
  current,
  deltaLabel,
  expected,
  axisLabels,
  formatX,
  goal = null,
  tone,
  x,
  xDomain,
  xLabel,
  yDomain,
  yLabel,
}: {
  baseline: Curve | null;
  compact?: boolean;
  compare?: Mark | null;
  current: Curve;
  deltaLabel: string | null;
  expected: Mark | null;
  axisLabels: { format: (value: number) => string; ticks: number[]; left: number; right: number };
  formatX: (value: number) => string;
  /** The value to reach, as a line across the chart. */
  goal?: { label: string; y: number } | null;
  tone?: Tone | null;
  x: number;
  xDomain: NumericDomain;
  xLabel?: string;
  yDomain: NumericDomain;
  yLabel?: string;
}) {
  const { left, right, ticks, format } = axisLabels;

  return (
    <ActivityPlot
      height={compact ? MIN_PLOT_HEIGHT : fitPlotHeight(PLOT_HEIGHT, MIN_PLOT_HEIGHT)}
      padding={{ left, right, top: TOP_ROOM }}
      xDomain={xDomain}
      xLabel={xLabel}
      yDomain={yDomain}
      yLabel={yLabel}
    >
      <ActivityPlotGridY format={format} ticks={ticks} />
      <ActivityPlotAxisX format={formatX} ticks={[xDomain[0], xDomain[1]]} />

      {yDomain[0] >= 0 && <ActivityPlotArea points={current.points} />}

      {goal && <GoalLine {...goal} />}

      {baseline && (
        <ActivityPlotLine
          className="stroke-muted-foreground stroke-2 [stroke-dasharray:5_5]"
          points={baseline.points}
        />
      )}

      <ActivityPlotLine points={current.points} />

      <FormulaMarks
        baseline={baseline}
        compare={compare}
        current={current}
        deltaLabel={deltaLabel}
        expected={expected}
        x={x}
      />

      {baseline?.y !== null && baseline?.y !== undefined && (
        <ActivityPlotDot
          className="fill-background stroke-muted-foreground"
          radius={MARK_RADIUS}
          x={x}
          y={baseline.y}
        />
      )}

      {compare && (
        <ActivityPlotDot
          className="fill-viz-accent-soft stroke-viz-accent"
          radius={MARK_RADIUS}
          x={compare.x}
          y={compare.y}
        />
      )}

      {current.y !== null && <LearnerPoint tone={tone} x={x} y={current.y} />}

      {expected && (
        <ActivityPlotDot
          className="fill-success-text"
          radius={EXPECTED_RADIUS}
          x={expected.x}
          y={expected.y}
        />
      )}
    </ActivityPlot>
  );
}
