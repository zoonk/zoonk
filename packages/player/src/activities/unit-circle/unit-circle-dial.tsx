"use client";

import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { cn } from "@zoonk/ui/lib/utils";
import { keepSvgDrag, svgPoint } from "../_components/activity-place-handle";
import { FULL_TURN, angleAfterKey, pointerAngle, snapAngle } from "./unit-circle-angle";
import { onCircle } from "./unit-circle-label";
import { DialLabel, TangentMark, TrigLegsAndAngle, arcPath } from "./unit-circle-marks";
import { type TrigName, useTrigNames } from "./use-unit-circle-format";

type Vector = { x: number; y: number };
type TrigValues = Partial<Record<TrigName, number | null>>;

const MAX_SIZE = 300;
const RADIUS_SHARE = 0.34;
const HIT_RADIUS = 22;
const FOCUS_RADIUS = 17;
const HANDLE_RADIUS = 9;
const TARGET_RADIUS = 7;
const ARC_RADIUS = 22;
const LABEL_GAP = 8;
const ANGLE_LABEL_GAP = 16;
const HALF_TURN = 180;
const TARGET_LABEL_GAP = 14;
const SIDE_THRESHOLD = 0.35;

function sideAnchor(degrees: number): "end" | "middle" | "start" {
  const across = Math.cos((degrees * Math.PI) / HALF_TURN);

  if (across > SIDE_THRESHOLD) {
    return "start";
  }

  return across < -SIDE_THRESHOLD ? "end" : "middle";
}

function DialHandle({
  disabled,
  label,
  onKeyDown,
  onPointer,
  point,
  value,
  valueText,
}: {
  disabled: boolean;
  label: string;
  onKeyDown: (event: React.KeyboardEvent<SVGGElement>) => void;
  onPointer: (event: React.PointerEvent<SVGGElement>) => void;
  point: Vector;
  value: number;
  valueText: string;
}) {
  return (
    <g
      aria-disabled={disabled || undefined}
      aria-label={label}
      aria-valuemax={FULL_TURN}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={cn(
        "group/point outline-none",
        disabled ? "cursor-default" : "cursor-grab touch-none active:cursor-grabbing",
      )}
      onKeyDown={onKeyDown}
      // oxlint-disable-next-line zoonk/held-press-control -- The slider captures the live pointer to drag. A replayed click cannot capture it.
      onPointerDown={(event) => {
        if (!disabled) {
          event.currentTarget.setPointerCapture(event.pointerId);
          onPointer(event);
        }
      }}
      onPointerMove={(event) => {
        if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) {
          onPointer(event);
        }
      }}
      ref={disabled ? undefined : keepSvgDrag}
      role="slider"
      tabIndex={disabled ? -1 : 0}
    >
      <circle
        className={cn("fill-foreground/10", disabled && "opacity-0")}
        cx={point.x}
        cy={point.y}
        r={HIT_RADIUS}
      />
      <circle
        className="stroke-ring fill-none opacity-0 group-focus-visible/point:opacity-100"
        cx={point.x}
        cy={point.y}
        r={FOCUS_RADIUS}
        strokeWidth={3}
      />
      <circle
        className="fill-foreground stroke-background"
        cx={point.x}
        cy={point.y}
        r={HANDLE_RADIUS}
        strokeWidth={2.5}
      />
    </g>
  );
}

export function UnitCircleDial({
  angleLabel,
  degrees,
  disabled,
  formatValue,
  label,
  onChange,
  show,
  step,
  target,
  values,
  valueText,
}: {
  angleLabel: string;
  degrees: number;
  disabled: boolean;
  formatValue: (value: number | null) => string;
  label: string;
  onChange: (degrees: number) => void;
  show: readonly TrigName[];
  step: number;
  target: { degrees: number; label: string } | null;
  values: TrigValues;
  valueText: string;
}) {
  const names = useTrigNames();
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  const size = Math.min(width, MAX_SIZE);
  const radius = size * RADIUS_SHARE;
  const center = { x: width / 2, y: size / 2 };
  const point = onCircle(center, radius, degrees);

  function handleKeyDown(event: React.KeyboardEvent<SVGGElement>) {
    const next = disabled ? null : angleAfterKey({ degrees, key: event.key, step });

    if (next !== null) {
      event.preventDefault();
      event.stopPropagation();
      onChange(next);
    }
  }

  function handlePointer(event: React.PointerEvent<SVGGElement>) {
    const pixel = svgPoint(event);

    if (pixel) {
      onChange(snapAngle(pointerAngle(center, pixel), step));
    }
  }

  return (
    <div className="w-full" ref={ref}>
      <svg
        className="block overflow-visible select-none"
        height={size}
        viewBox={`0 0 ${width} ${size}`}
        width={width}
      >
        <g aria-hidden="true" className="stroke-viz-grid" strokeWidth={1.5}>
          <path
            d={`M${center.x - radius - HIT_RADIUS} ${center.y} H${center.x + radius + HIT_RADIUS}`}
          />
          <path
            d={`M${center.x} ${center.y - radius - HIT_RADIUS} V${center.y + radius + HIT_RADIUS}`}
          />
        </g>

        <circle
          aria-hidden="true"
          className="stroke-muted-foreground fill-none"
          cx={center.x}
          cy={center.y}
          r={radius}
          strokeWidth={2}
        />

        {target && (
          <DialLabel
            anchor={sideAnchor(target.degrees)}
            className="fill-success"
            point={onCircle(center, radius + TARGET_LABEL_GAP, target.degrees)}
          >
            {target.label}
          </DialLabel>
        )}

        {target && (
          <circle
            aria-hidden="true"
            className="fill-background stroke-success"
            cx={onCircle(center, radius, target.degrees).x}
            cy={onCircle(center, radius, target.degrees).y}
            r={TARGET_RADIUS}
            strokeWidth={2.5}
          />
        )}

        {degrees > 0 && degrees < FULL_TURN && (
          <path
            aria-hidden="true"
            className="stroke-muted-foreground fill-none"
            d={arcPath(center, ARC_RADIUS, degrees)}
            strokeWidth={1.5}
          />
        )}

        <path
          aria-hidden="true"
          className="stroke-foreground"
          d={`M${center.x} ${center.y} L${point.x} ${point.y}`}
          strokeWidth={2}
        />

        <TrigLegsAndAngle
          angle={{
            degrees,
            distance: ARC_RADIUS + ANGLE_LABEL_GAP,
            label: target?.degrees === degrees ? "" : angleLabel,
          }}
          canvas={{ width }}
          center={center}
          formatValue={formatValue}
          names={names}
          point={point}
          radius={radius}
          show={show}
          target={target ? onCircle(center, radius, target.degrees) : null}
          values={values}
        />

        {show.includes("tan") && (
          <TangentMark
            center={center}
            formatValue={formatValue}
            limit={size / 2 - LABEL_GAP}
            name={names.tan}
            radius={radius}
            value={values.tan ?? null}
          />
        )}

        <DialHandle
          disabled={disabled}
          label={label}
          onKeyDown={handleKeyDown}
          onPointer={handlePointer}
          point={point}
          value={degrees}
          valueText={valueText}
        />
      </svg>
    </div>
  );
}
