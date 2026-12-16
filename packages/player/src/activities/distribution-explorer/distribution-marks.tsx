"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { ActivityPlaceHandle } from "../_components/activity-place-handle";
import { usePlotScales } from "../_components/activity-plot";
import { DRAWING_LABEL_HALO } from "../_utils/drawing-label";
import { type SnapRange } from "../_utils/snap-value";

const PILL_HEIGHT = 26;
const HANDLE_GAP = 48;
const PILL_PADDING = 10;
const CHAR_WIDTH = 8;
const PILL_OFFSET = 18;
const TICK_OFFSET = 18;
const TICK_DROP = 4;
const MEAN_LABEL_RISE = 4;
const TICK_CLEARANCE = 36;
const TAIL_GAP = 6;
const TAIL_RISE = HANDLE_GAP - PILL_OFFSET + PILL_HEIGHT / 2 + TAIL_GAP;
const MIN_TAIL_ROOM = 48;
const TARGET_LABEL_DROP = 52;
const TARGET_CHAR_WIDTH = 7;

function pillWidth(label: string): number {
  return label.length * CHAR_WIDTH + 2 * PILL_PADDING;
}

export function DistributionHandle({
  disabled,
  label,
  onChange,
  lower,
  range,
  value,
  valueLabel,
  valueText,
}: {
  disabled: boolean;
  label: string;
  onChange: (value: number) => void;
  lower?: { label: string; value: number };
  range: SnapRange;
  value: number;
  valueLabel: string;
  valueText: string;
}) {
  const { x, y } = usePlotScales();
  const [bottom, top] = y.range;
  const cx = x.toPixel(value);
  const width = pillWidth(valueLabel);

  const crowded =
    lower &&
    cx - x.toPixel(lower.value) <
      Math.max(HANDLE_GAP, (width + pillWidth(lower.label)) / 2 + TICK_DROP);

  const cy = bottom + PILL_OFFSET - (crowded ? HANDLE_GAP : 0);

  const labelX = Math.max(width / 2, Math.min(cx, x.range[1] + x.range[0] - width / 2));

  return (
    <ActivityPlaceHandle
      cx={cx}
      cy={cy}
      disabled={disabled}
      label={label}
      onChange={onChange}
      range={range}
      scale={x}
      value={value}
      valueText={valueText}
    >
      <path className="stroke-viz-accent" d={`M${cx} ${top} V${cy}`} strokeWidth={2} />
      <rect
        className="fill-viz-accent stroke-ring stroke-0 group-focus-visible/handle:stroke-3"
        height={PILL_HEIGHT}
        rx={PILL_HEIGHT / 2}
        width={width}
        x={labelX - width / 2}
        y={cy - PILL_HEIGHT / 2}
      />
      <text
        className="fill-background font-semibold tabular-nums"
        dominantBaseline="central"
        textAnchor="middle"
        x={labelX}
        y={cy}
      >
        {valueLabel}
      </text>
    </ActivityPlaceHandle>
  );
}

export function DistributionTicks({
  format,
  handles,
  ticks,
}: {
  format: (value: number) => string;
  handles: readonly number[];
  ticks: readonly number[];
}) {
  const { x, y } = usePlotScales();
  const [bottom] = y.range;
  const [left, right] = x.range;

  const visible = ticks.filter((tick) =>
    handles.every((handle) => Math.abs(x.toPixel(tick) - x.toPixel(handle)) >= TICK_CLEARANCE),
  );

  return (
    <g aria-hidden="true">
      <path className="stroke-viz-grid" d={`M${left} ${bottom} H${right}`} strokeWidth={1.5} />
      {visible.map((tick) => (
        <text
          className="fill-muted-foreground"
          key={tick}
          textAnchor="middle"
          x={x.toPixel(tick)}
          y={bottom + TICK_OFFSET + TICK_DROP}
        >
          {format(tick)}
        </text>
      ))}
    </g>
  );
}

export function DistributionTails({
  below,
  above,
  handles,
}: {
  above: string;
  below: string;
  handles: readonly [number, number];
}) {
  const { x, y } = usePlotScales();
  const [bottom] = y.range;
  const [left, right] = x.range;
  const [from, to] = [x.toPixel(handles[0]), x.toPixel(handles[1])];

  return (
    <g aria-hidden="true" className={cn("fill-muted-foreground", DRAWING_LABEL_HALO)}>
      {from - left >= MIN_TAIL_ROOM && (
        <text textAnchor="end" x={from - TAIL_GAP} y={bottom - TAIL_RISE}>
          {below}
        </text>
      )}
      {right - to >= MIN_TAIL_ROOM && (
        <text textAnchor="start" x={to + TAIL_GAP} y={bottom - TAIL_RISE}>
          {above}
        </text>
      )}
    </g>
  );
}

/** The right range and its share, named under the handles in room the chart holds from the start. */
export function DistributionTarget({
  label,
  target,
}: {
  label: string;
  target: { from: number; to: number };
}) {
  const { x, y } = usePlotScales();
  const [bottom, top] = y.range;
  const [left, right] = x.range;
  const [from, to] = [x.toPixel(target.from), x.toPixel(target.to)];
  const half = (label.length * TARGET_CHAR_WIDTH) / 2;
  const center = Math.min(Math.max((from + to) / 2, left + half), right - half);

  return (
    <g aria-hidden="true" className="in-data-arrives:animate-settle [--settle-from:1]">
      <path
        className="stroke-success"
        d={`M${from} ${bottom} V${top} M${to} ${bottom} V${top}`}
        strokeDasharray="4 3"
        strokeWidth={2}
      />
      <text
        className="fill-success-text font-semibold tabular-nums"
        textAnchor="middle"
        x={center}
        y={bottom + TARGET_LABEL_DROP}
      >
        {label}
      </text>
    </g>
  );
}

export function DistributionMean({ label, value }: { label: string; value: number }) {
  const { x, y } = usePlotScales();
  const [bottom, top] = y.range;
  const at = x.toPixel(value);

  return (
    <g aria-hidden="true">
      <path
        className="stroke-muted-foreground/50"
        d={`M${at} ${bottom} V${top}`}
        strokeDasharray="3 4"
      />
      <text
        className={cn("fill-muted-foreground", DRAWING_LABEL_HALO)}
        textAnchor="middle"
        x={at}
        y={top - MEAN_LABEL_RISE}
      >
        {label}
      </text>
    </g>
  );
}
